import type { RewardSticker } from '../../types/task';

const STICKER_WIDTH = 170;
const STICKER_HEIGHT = 90;
const BOARD_WIDTH = 1100;
const BOARD_HEIGHT = 520;
const BOARD_PADDING = 12;

export function normalizeRewardVerb(item: Pick<RewardSticker, 'verb' | 'rawText' | 'object'>): RewardSticker['verb'] {
    if (item.verb !== 'eat') return item.verb;
    const text = `${item.rawText || ''} ${item.object || ''}`.toLowerCase();
    const looksLikeDrink = /(喝|饮料|奶茶|咖啡|可乐|果汁|茶|drink)/i.test(text);
    const looksLikeEat = /(吃|鸡翅|炸鸡|汉堡|拉面|饭|火锅|寿司|pizza|eat)/i.test(text);
    if (looksLikeDrink && !looksLikeEat) return 'drink';
    return item.verb;
}

export function createStickerPlacement(
    occupied: Array<{ x: number; y: number }> = []
) {
    const minX = BOARD_PADDING;
    const maxX = BOARD_WIDTH - STICKER_WIDTH - BOARD_PADDING;
    const minY = BOARD_PADDING;
    const maxY = BOARD_HEIGHT - STICKER_HEIGHT - BOARD_PADDING;

    const isTooClose = (x: number, y: number) =>
        occupied.some((p) => Math.abs(p.x - x) < STICKER_WIDTH * 0.7 && Math.abs(p.y - y) < STICKER_HEIGHT * 0.7);

    for (let attempt = 0; attempt < 36; attempt++) {
        const x = Math.round(minX + Math.random() * (maxX - minX));
        const y = Math.round(minY + Math.random() * (maxY - minY));
        if (!isTooClose(x, y)) {
            let rotation = Math.round(-14 + Math.random() * 28);
            if (Math.abs(rotation) < 4) rotation = rotation >= 0 ? 4 : -4;
            return { x, y, rotation, zIndex: 1 };
        }
    }

    let rotation = Math.round(-14 + Math.random() * 28);
    if (Math.abs(rotation) < 4) rotation = rotation >= 0 ? 4 : -4;
    return {
        x: Math.round(minX + Math.random() * (maxX - minX)),
        y: Math.round(minY + Math.random() * (maxY - minY)),
        rotation,
        zIndex: 1,
    };
}
