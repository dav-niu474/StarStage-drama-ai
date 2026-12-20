import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { parseCharacterBible, isCharacterBibleEmpty, bibleSummary } from '@/lib/asset-bible';
import { tryCompleteBible } from '@/lib/bible-generation';

// GET /api/dramas/[id]/characters - List characters for a drama
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: dramaId } = await params;
    const characters = await db.character.findMany({
      where: { dramaId },
      orderBy: { createdAt: 'asc' },
    });

    return NextResponse.json({ characters });
  } catch (error) {
    console.error('Failed to list characters:', error);
    return NextResponse.json({ error: 'Failed to list characters' }, { status: 500 });
  }
}

// POST /api/dramas/[id]/characters - Create character
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: dramaId } = await params;
    const body = await request.json();
    const { name, role, gender, age, appearance, personality, voiceStyle, bible } = body;

    if (!name) {
      return NextResponse.json({ error: 'Name is required' }, { status: 400 });
    }
    if (bible !== undefined && (!bible || typeof bible !== 'object' || Array.isArray(bible))) {
      return NextResponse.json({ error: 'bible must be an object' }, { status: 400 });
    }

    // 传了 bible 就用传入的；没传但带描述则圣经随描述同步生成；
    // 无描述不强行生成。生成失败不丢创建，响应带 bibleError 原文。
    const parsedBible = bible ? parseCharacterBible(bible) : null;
    const hasBible = !!parsedBible && !isCharacterBibleEmpty(parsedBible);
    const summary = hasBible ? bibleSummary(parsedBible) : '';
    const character = await (db.character.create as any)({
      data: {
        dramaId,
        name,
        role: role || 'supporting',
        gender: gender || 'unknown',
        age: age || '',
        appearance: appearance || summary || '',
        personality: personality || '',
        ...(voiceStyle ? { voiceStyle } : hasBible && parsedBible.voice ? { voiceStyle: parsedBible.voice } : {}),
        ...(hasBible ? { bible: JSON.stringify(parsedBible), bibleVersion: 1 } : {}),
      },
    });

    const hasDescription = Boolean(
      (typeof appearance === 'string' && appearance.trim()) ||
      (typeof personality === 'string' && personality.trim()),
    );
    if (!hasBible && hasDescription) {
      const { entity, bibleError } = await tryCompleteBible('character', character.id);
      return NextResponse.json(
        bibleError ? { ...character, bibleError } : entity,
        { status: 201 },
      );
    }

    return NextResponse.json(character, { status: 201 });
  } catch (error) {
    console.error('Failed to create character:', error);
    return NextResponse.json({ error: 'Failed to create character' }, { status: 500 });
  }
}

// PATCH /api/dramas/[id]/characters - Update a character (e.g., assign voiceId)
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: dramaId } = await params;
    const body = await request.json();
    const { characterId, voiceId, voiceStyle, personality, appearance, imagePrompt, bible } = body;

    if (!characterId) {
      return NextResponse.json({ error: 'characterId is required' }, { status: 400 });
    }

    // Verify character belongs to this drama
    const character = await db.character.findUnique({
      where: { id: characterId },
    });

    if (!character || character.dramaId !== dramaId) {
      return NextResponse.json({ error: 'Character not found in this drama' }, { status: 404 });
    }

    // Build update data from provided fields
    const updateData: Record<string, unknown> = {};
    if (voiceId !== undefined) updateData.voiceId = voiceId;
    if (voiceStyle !== undefined) updateData.voiceStyle = voiceStyle;
    if (personality !== undefined) updateData.personality = personality;
    if (appearance !== undefined) updateData.appearance = appearance;
    if (imagePrompt !== undefined) updateData.imagePrompt = imagePrompt;
    if (bible !== undefined) {
      if (!bible || typeof bible !== 'object' || Array.isArray(bible)) {
        return NextResponse.json({ error: 'bible must be an object' }, { status: 400 });
      }
      // 与存量圣经合并后 normalize（未传字段保留，传空串即清空），版本 +1，
      // appearance 同步为圣经摘要，下游旧通道读到的仍是最新锚点描述。
      const existing = parseCharacterBible((character as any).bible ?? '{}');
      const normalized = parseCharacterBible({ ...existing, ...(bible as Record<string, unknown>) });
      updateData.bible = JSON.stringify(normalized);
      updateData.bibleVersion = (((character as any).bibleVersion as number) || 0) + 1;
      const summary = bibleSummary(normalized);
      if (summary) updateData.appearance = summary;
      if (normalized.voice) updateData.voiceStyle = normalized.voice;
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
    }

    const updated = await (db.character.update as any)({
      where: { id: characterId },
      data: updateData,
    });

    return NextResponse.json({ character: updated });
  } catch (error) {
    console.error('Failed to update character:', error);
    return NextResponse.json({ error: 'Failed to update character' }, { status: 500 });
  }
}
