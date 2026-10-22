"use client";

import { useOptimistic, useTransition, useState } from "react";
import { buzz, sfx } from "@/lib/sfx";
import { toggleReactionOptimisticAction } from "@/app/actions";

interface Reaction {
  emoji: string;
  user_id: string;
}

interface OptimisticReactionsProps {
  slug: string;
  cycleId: string;
  reviewUserId: string;
  reviewerName: string;
  currentUserId: string;
  initialReactions: Reaction[];
  reactionsConfig: [string, string][];
}

export default function OptimisticReactions({
  slug,
  cycleId,
  reviewUserId,
  reviewerName,
  currentUserId,
  initialReactions,
  reactionsConfig,
}: OptimisticReactionsProps) {
  const [, startTransition] = useTransition();
  const [reactions, setReactions] = useState<Reaction[]>(initialReactions);

  // Actualización optimista instantánea (0ms de latencia en UI)
  const [optimisticReactions, setOptimisticReactions] = useOptimistic(
    reactions,
    (state: Reaction[], clickedEmoji: string) => {
      const alreadyHasThis = state.some(
        (r) => r.user_id === currentUserId && r.emoji === clickedEmoji
      );

      if (alreadyHasThis) {
        // Quitar reacción
        return state.filter(
          (r) => !(r.user_id === currentUserId && r.emoji === clickedEmoji)
        );
      } else {
        // Quitar cualquier otra reacción previa del usuario y poner la nueva
        const withoutOld = state.filter((r) => r.user_id !== currentUserId);
        return [...withoutOld, { emoji: clickedEmoji, user_id: currentUserId }];
      }
    }
  );

  const handleToggle = (emoji: string) => {
    const alreadyHas = optimisticReactions.some(
      (r) => r.user_id === currentUserId && r.emoji === emoji
    );

    if (alreadyHas) {
      sfx.click();
      buzz(4);
    } else {
      sfx.kick();
      buzz(7);
    }

    startTransition(async () => {
      setOptimisticReactions(emoji);
      try {
        await toggleReactionOptimisticAction(slug, cycleId, reviewUserId, emoji);
        setReactions((prev) => {
          const has = prev.some((r) => r.user_id === currentUserId && r.emoji === emoji);
          if (has) {
            return prev.filter((r) => !(r.user_id === currentUserId && r.emoji === emoji));
          } else {
            return [...prev.filter((r) => r.user_id !== currentUserId), { emoji, user_id: currentUserId }];
          }
        });
      } catch {
        // En caso de error, sincroniza estado previo
        setReactions((prev) => [...prev]);
      }
    });
  };

  return (
    <div
      className="row"
      role="group"
      aria-label={`Reaccionar a la reseña de ${reviewerName}`}
      style={{ gap: 6 }}
    >
      {reactionsConfig.map(([val, label]) => {
        const count = optimisticReactions.filter((x) => x.emoji === val).length;
        const mine = optimisticReactions.some(
          (x) => x.emoji === val && x.user_id === currentUserId
        );

        return (
          <button
            key={val}
            type="button"
            onClick={() => handleToggle(val)}
            className={`react ${mine ? "on" : ""}`}
            aria-pressed={mine}
            style={{
              cursor: "pointer",
              transform: mine ? "scale(1.05)" : "scale(1)",
              transition: "transform 150ms cubic-bezier(.25,1,.5,1), background 180ms, border-color 180ms",
            }}
          >
            {label}
            {count > 0 && <span style={{ marginLeft: 5, fontWeight: 700 }}>{count}</span>}
          </button>
        );
      })}
    </div>
  );
}
