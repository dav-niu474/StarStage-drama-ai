import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { parseSceneBible, isSceneBibleEmpty, bibleSummary } from '@/lib/asset-bible';
import { tryCompleteBible } from '@/lib/bible-generation';

// GET /api/dramas/[id]/scenes - List scenes for a drama
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: dramaId } = await params;
    const scenes = await db.scene.findMany({
      where: { dramaId },
      orderBy: { createdAt: 'asc' },
    });

    return NextResponse.json({ scenes });
  } catch (error) {
    console.error('Failed to list scenes:', error);
    return NextResponse.json({ error: 'Failed to list scenes' }, { status: 500 });
  }
}

// POST /api/dramas/[id]/scenes - Create scene
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: dramaId } = await params;
    const body = await request.json();
    const { location, timeOfDay, description, prompt, bible } = body;

    if (!location) {
      return NextResponse.json({ error: 'Location is required' }, { status: 400 });
    }
    if (bible !== undefined && (!bible || typeof bible !== 'object' || Array.isArray(bible))) {
      return NextResponse.json({ error: 'bible must be an object' }, { status: 400 });
    }

    // 传了 bible 就用传入的；没传但带描述则圣经随描述同步生成；
    // 无描述不强行生成。生成失败不丢创建，响应带 bibleError 原文。
    const parsedBible = bible ? parseSceneBible(bible) : null;
    const hasBible = !!parsedBible && !isSceneBibleEmpty(parsedBible);
    const summary = hasBible ? bibleSummary(parsedBible) : '';
    const scene = await (db.scene.create as any)({
      data: {
        dramaId,
        location,
        timeOfDay: timeOfDay || 'day',
        description: description || summary || '',
        prompt: prompt || '',
        ...(hasBible ? { bible: JSON.stringify(parsedBible), bibleVersion: 1 } : {}),
      },
    });

    const hasDescription = Boolean(
      (typeof description === 'string' && description.trim()) ||
      (typeof prompt === 'string' && prompt.trim()),
    );
    if (!hasBible && hasDescription) {
      const { entity, bibleError } = await tryCompleteBible('scene', scene.id);
      return NextResponse.json(
        bibleError ? { ...scene, bibleError } : entity,
        { status: 201 },
      );
    }

    return NextResponse.json(scene, { status: 201 });
  } catch (error) {
    console.error('Failed to create scene:', error);
    return NextResponse.json({ error: 'Failed to create scene' }, { status: 500 });
  }
}

// PATCH /api/dramas/[id]/scenes - Update a scene belonging to this drama
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: dramaId } = await params;
    const body = await request.json();
    const { sceneId, description, timeOfDay, prompt, bible } = body;

    if (!sceneId) {
      return NextResponse.json({ error: 'sceneId is required' }, { status: 400 });
    }

    const scene = await db.scene.findUnique({ where: { id: sceneId } });
    if (!scene || scene.dramaId !== dramaId) {
      return NextResponse.json({ error: 'Scene not found in this drama' }, { status: 404 });
    }

    const data: Record<string, unknown> = {};
    if (description !== undefined) data.description = String(description);
    if (timeOfDay !== undefined) data.timeOfDay = String(timeOfDay);
    if (prompt !== undefined) data.prompt = String(prompt);
    if (bible !== undefined) {
      if (!bible || typeof bible !== 'object' || Array.isArray(bible)) {
        return NextResponse.json({ error: 'bible must be an object' }, { status: 400 });
      }
      // 与存量圣经合并后 normalize，版本 +1，description 同步为圣经摘要。
      const existing = parseSceneBible((scene as any).bible ?? '{}');
      const normalized = parseSceneBible({ ...existing, ...(bible as Record<string, unknown>) });
      data.bible = JSON.stringify(normalized);
      data.bibleVersion = (((scene as any).bibleVersion as number) || 0) + 1;
      const summary = bibleSummary(normalized);
      if (summary) data.description = summary;
    }
    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
    }

    const updated = await (db.scene.update as any)({ where: { id: sceneId }, data });
    return NextResponse.json(updated);
  } catch (error) {
    console.error('Failed to update scene:', error);
    return NextResponse.json({ error: 'Failed to update scene' }, { status: 500 });
  }
}
