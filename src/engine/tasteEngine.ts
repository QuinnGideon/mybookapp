import type {
  AppSettings,
  BookItem,
  ComputedSourceAttribution,
  InfluenceItem,
  RankedBook,
  TasteTrait,
} from '../types';

/**
 * Computes the user's live Taste Trait profile (0-100 per trait) from:
 * 1. Cross-media influences (Movies, TV, Anime) weighted by user weight & sentiment
 * 2. Finished books (4-5 star books reinforce traits; 1-2 star books dampen them)
 */
export function computeTraitProfile(
  influences: InfluenceItem[],
  books: BookItem[]
): Record<TasteTrait, number> {
  const scores: Record<TasteTrait, number> = {
    'strategic-chess': 10,
    'messy-reality': 10,
    'relentless-pace': 10,
    'institutional-rot': 10,
    'unreliable-reality': 10,
    'tragic-utilitarian': 10,
    'sharp-dialogue': 10,
    'historical-depth': 10,
    'small-cast': 10,
    'commanding-narration': 10,
    'competence-craft': 10,
  };

  for (const inf of influences) {
    const mult = inf.sentiment === 'loved' ? 1.0 : inf.sentiment === 'liked' ? 0.65 : -0.6;
    for (const trait of inf.traits) {
      scores[trait] = Math.max(0, scores[trait] + (inf.weight / 100) * 18 * mult);
    }
  }

  for (const book of books) {
    if (book.status !== 'finished' || !book.userRating || book.shelf !== 'leisure') continue;
    const delta = (book.userRating - 3) * 8; // 5★ -> +16, 4★ -> +8, 3★ -> 0, 2★ -> -8
    for (const trait of book.traits) {
      scores[trait] = Math.max(0, scores[trait] + delta);
    }
  }

  // Normalize to 0-100
  const maxVal = Math.max(1, ...Object.values(scores));
  for (const key of Object.keys(scores) as TasteTrait[]) {
    scores[key] = Math.round((scores[key] / maxVal) * 100);
  }
  return scores;
}

/**
 * Ranks unread/queued leisure books using the live Taste Graph + Exploit/Explore dial.
 */
export function rankRecommendations(
  books: BookItem[],
  influences: InfluenceItem[],
  settings: AppSettings
): RankedBook[] {
  const traitProfile = computeTraitProfile(influences, books);
  const influenceMap = new Map(influences.map((i) => [i.id, i]));
  const finishedFavorites = books.filter(
    (b) => b.shelf === 'leisure' && b.status === 'finished' && (b.userRating ?? 0) >= 4.5
  );

  const candidates = books.filter((b) => {
    if (b.shelf !== 'leisure') return false;
    if (b.status !== 'recommended' && b.status !== 'queued') return false;

    if (settings.standaloneOrBook1Only) {
      const ok =
        b.seriesPosition === 'Standalone' ||
        b.seriesPosition === 'Book 1' ||
        b.seriesPosition === 'Book 1 (Works Standalone)';
      if (!ok) return false;
    }

    if (settings.gearFilter === 'high-velocity' && b.gear !== 'high-velocity' && b.gear !== 'epic-strategy') {
      return false;
    }
    if (settings.gearFilter === 'psychological' && b.gear !== 'psychological') {
      return false;
    }
    if (settings.gearFilter === 'small-cast' && !b.smallCast) {
      return false;
    }

    return true;
  });

  const ranked: RankedBook[] = candidates.map((book) => {
    // 1. Trait alignment score (0 - 100)
    const traitAvg =
      book.traits.length > 0
        ? book.traits.reduce((acc, t) => acc + (traitProfile[t] ?? 50), 0) / book.traits.length
        : 65;

    // 2. Direct influence link boost & attribution breakdown
    const rawAttributions: Array<{
      id: string;
      title: string;
      type: ComputedSourceAttribution['type'];
      rawScore: number;
      reason: string;
      isBookAnchor?: boolean;
    }> = [];

    for (const link of book.influenceLinks) {
      const inf = influenceMap.get(link.influenceId);
      if (!inf || inf.sentiment === 'disliked') continue;
      const weighted = (link.strength * inf.weight) / 100;
      rawAttributions.push({
        id: inf.id,
        title: inf.title,
        type: inf.type,
        rawScore: weighted,
        reason: link.reason,
      });
    }

    // Also find top matching finished favorite audiobook (same author/narrator or shared traits)
    let bestFinishedMatch: { book: BookItem; score: number; reason: string } | null = null;
    for (const fav of finishedFavorites) {
      let score = 0;
      let reason = '';
      if (fav.narrator && book.narrator && fav.narrator === book.narrator) {
        score += 95;
        reason = `Same narrator (${book.narrator}) you loved`;
      } else if (fav.author === book.author) {
        score += 90;
        reason = `Same author (${book.author}) you rated ${fav.userRating}★`;
      } else {
        const shared = book.traits.filter((t) => fav.traits.includes(t));
        if (shared.length >= 2) {
          score += shared.length * 24;
          reason = `Shares ${shared.length} core traits with your ${fav.userRating}★ listen`;
        }
      }
      if (score > 0 && (!bestFinishedMatch || score > bestFinishedMatch.score)) {
        bestFinishedMatch = { book: fav, score, reason };
      }
    }

    if (bestFinishedMatch) {
      rawAttributions.push({
        id: bestFinishedMatch.book.id,
        title: bestFinishedMatch.book.title,
        type: bestFinishedMatch.book.format === 'audiobook' ? 'audiobook' : 'book',
        rawScore: bestFinishedMatch.score,
        reason: bestFinishedMatch.reason,
        isBookAnchor: true,
      });
    }

    // Take top 3 attributions and normalize to 100%
    rawAttributions.sort((a, b) => b.rawScore - a.rawScore);
    const topSources = rawAttributions.slice(0, 3);
    const totalRaw = topSources.reduce((sum, s) => sum + s.rawScore, 0) || 1;
    let remaining = 100;
    const attributions: ComputedSourceAttribution[] = topSources.map((s, idx) => {
      const pct =
        idx === topSources.length - 1
          ? Math.max(1, remaining)
          : Math.max(1, Math.round((s.rawScore / totalRaw) * 100));
      remaining -= pct;
      return {
        id: s.id,
        title: s.title,
        type: s.type,
        pct,
        reason: s.reason,
        isBookAnchor: s.isBookAnchor,
      };
    });

    // Base Match Score (72 - 98 range)
    const linkBonus = topSources.length > 0 ? Math.min(18, topSources[0].rawScore / 5.5) : 5;
    const matchScore = Math.min(
      98,
      Math.max(70, Math.round(traitAvg * 0.8 + linkBonus + (book.status === 'queued' ? 4 : 0)))
    );

    // Exploit vs. Explore Dial Fit:
    // At low exploreLevel (e.g. 22%), books with low exploreIndex & high matchScore dominate.
    // At high exploreLevel (e.g. 80%), books with high exploreIndex (wildcards) rise to the top.
    const distFromDial = Math.abs(book.exploreIndex - settings.exploreLevel);
    const proximityScore = 100 - distFromDial;
    const exploitWeight = 1 - settings.exploreLevel / 100;
    const dialFitScore = proximityScore * 0.56 + matchScore * (0.34 + exploitWeight * 0.22);

    return {
      book,
      matchScore,
      dialFitScore,
      attributions,
      isWildcard: book.exploreIndex >= 65,
    };
  });

  ranked.sort((a, b) => b.dialFitScore - a.dialFitScore);
  return ranked;
}

export function getDialModeLabel(exploreLevel: number): {
  title: string;
  subtitle: string;
} {
  if (exploreLevel <= 30) {
    return {
      title: 'Deep Exploit · High-Confidence',
      subtitle: 'Locked onto your proven hits, favorite narrators, and core thriller/strategy DNA.',
    };
  }
  if (exploreLevel <= 60) {
    return {
      title: 'Balanced · Adjacent Leaps',
      subtitle: 'Blends proven hooks with fresh settings, historical angles, and deeper political arcs.',
    };
  }
  return {
    title: 'High Explore · Wildcard Frontier',
    subtitle: 'Genre leaps and bold stretches pulled by a single sharp trait like dialogue or strategy.',
  };
}
