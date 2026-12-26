import type {
  AppSettings,
  BookItem,
  ComputedSourceAttribution,
  InfluenceItem,
  RankedBook,
  TasteTrait,
} from '../types';

/**
 * Computes the user's live Taste Trait profile (0-100 per trait) dynamically from
 * whatever traits exist in their movies, shows, anime, books, and customTraits.
 */
export function computeTraitProfile(
  influences: InfluenceItem[],
  books: BookItem[],
  customTraits?: Record<string, string>
): Record<TasteTrait, number> {
  const scores: Record<TasteTrait, number> = {};

  const ensureTrait = (t: string) => {
    if (scores[t] === undefined) scores[t] = 10;
  };

  if (customTraits) {
    for (const key of Object.keys(customTraits)) ensureTrait(key);
  }
  for (const inf of influences) {
    for (const t of inf.traits) ensureTrait(t);
  }
  for (const book of books) {
    for (const t of book.traits) ensureTrait(t);
  }

  for (const inf of influences) {
    const mult = inf.sentiment === 'loved' ? 1.0 : inf.sentiment === 'liked' ? 0.65 : -0.6;
    for (const trait of inf.traits) {
      scores[trait] = Math.max(0, (scores[trait] ?? 10) + (inf.weight / 100) * 18 * mult);
    }
  }

  const REACTION_TRAIT_BOOSTS: Record<string, Array<[string, number]>> = {
    'Couldn’t stop': [['relentless-pace', 8]],
    'Incredible narrator': [['commanding-narration', 10]],
    'Smart twists': [
      ['unreliable-reality', 7],
      ['strategic-chess', 5],
    ],
    'Great pacing': [['relentless-pace', 7]],
    'Stuck with me': [
      ['messy-reality', 6],
      ['historical-depth', 5],
    ],
    'Too many characters': [['small-cast', 9]],
    'Slow start': [['relentless-pace', 6]],
  };

  for (const book of books) {
    if (book.status !== 'finished' || book.shelf !== 'leisure') continue;
    if (book.userRating) {
      const delta = (book.userRating - 3) * 8;
      for (const trait of book.traits) {
        scores[trait] = Math.max(0, (scores[trait] ?? 10) + delta);
      }
    }
    if (Array.isArray(book.reactionTags)) {
      for (const tag of book.reactionTags) {
        const boosts = REACTION_TRAIT_BOOSTS[tag];
        if (!boosts) continue;
        for (const [traitKey, pts] of boosts) {
          if (scores[traitKey] !== undefined) {
            scores[traitKey] = Math.max(0, scores[traitKey] + pts);
          }
        }
      }
    }
  }

  const values = Object.values(scores);
  const maxVal = Math.max(1, ...values);
  for (const key of Object.keys(scores)) {
    scores[key] = Math.round((scores[key] / maxVal) * 100);
  }
  return scores;
}

/**
 * Ranks unread/queued leisure books using the live Taste Profile + Discovery Dial.
 */
export function rankRecommendations(
  books: BookItem[],
  influences: InfluenceItem[],
  settings: AppSettings,
  customTraits?: Record<string, string>
): RankedBook[] {
  const traitProfile = computeTraitProfile(influences, books, customTraits);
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

    if (
      settings.gearFilter === 'high-velocity' &&
      b.gear !== 'high-velocity' &&
      b.gear !== 'epic-strategy'
    ) {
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
    const traitAvg =
      book.traits.length > 0
        ? book.traits.reduce((acc, t) => acc + (traitProfile[t] ?? 55), 0) / book.traits.length
        : 65;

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

    let bestFinishedMatch: { book: BookItem; score: number; reason: string } | null = null;
    for (const fav of finishedFavorites) {
      let score = 0;
      let reason = '';
      if (
        settings.readingFormat !== 'books' &&
        fav.narrator &&
        book.narrator &&
        fav.narrator === book.narrator
      ) {
        score += 95;
        reason = `Same narrator (${book.narrator}) you loved`;
      } else if (fav.author === book.author) {
        score += 90;
        reason = `Same author (${book.author}) you rated ${fav.userRating}★`;
      } else {
        const shared = book.traits.filter((t) => fav.traits.includes(t));
        if (shared.length >= 2) {
          score += shared.length * 24;
          reason = `Shares ${shared.length} core themes with your ${fav.userRating}★ favorite`;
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

    const linkBonus = topSources.length > 0 ? Math.min(18, topSources[0].rawScore / 5.5) : 5;
    const matchScore = Math.min(
      98,
      Math.max(70, Math.round(traitAvg * 0.8 + linkBonus + (book.status === 'queued' ? 4 : 0)))
    );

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
      title: 'Safe Bets',
      subtitle: 'Right in your wheelhouse—closest to the books, shows, and themes you love.',
    };
  }
  if (exploreLevel <= 60) {
    return {
      title: 'A Little Different',
      subtitle: 'Familiar hooks in fresh settings, historical eras, or new genres.',
    };
  }
  return {
    title: 'Surprise Me',
    subtitle: 'Bold genre leaps and wildcards pulled by a single favorite trait.',
  };
}
