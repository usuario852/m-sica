"use client";

import { useEffect, useState } from "react";
import { PEOPLE_PALETTE, inkOn } from "@/lib/people";
import { buzz, sfx } from "@/lib/sfx";
import PendingButton from "@/components/PendingButton";

interface ProfileCustomizerProps {
  slug: string;
  currentName: string;
  currentColor: string;
  takenColors: Record<string, string>; // hex (lowercase) -> display name
  action: (formData: FormData) => void;
}

export default function ProfileCustomizer({
  slug,
  currentName,
  currentColor,
  takenColors,
  action,
}: ProfileCustomizerProps) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(currentName);
  const [selectedColor, setSelectedColor] = useState(currentColor.toLowerCase());

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const activePal =
    PEOPLE_PALETTE.find((x) => x.c.toLowerCase() === selectedColor) ?? {
      c: currentColor,
      on: inkOn(currentColor),
      name: "Tu color actual",
    };

  const handleOpen = () => {
    sfx.click();
    buzz(6);
    setOpen(true);
  };

  const handleClose = () => {
    sfx.click();
    buzz(6);
    setOpen(false);
  };

  const handleColorSelect = (hex: string) => {
    setSelectedColor(hex.toLowerCase());
    sfx.click();
    buzz(8);
  };

  return (
    <>
      <button
        type="button"
        className="btn ghost small"
        onClick={handleOpen}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          fontWeight: 700,
          marginTop: 6,
        }}
      >
        <span
          style={{
            width: 14,
            height: 14,
            borderRadius: "50%",
            background: currentColor,
            display: "inline-block",
            boxShadow: "0 0 0 1px rgba(0,0,0,0.15)",
          }}
        />
        Personalizar mi perfil
      </button>

      {open && (
        <div
          className="dialog-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleClose();
          }}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.65)",
            backdropFilter: "blur(6px)",
            WebkitBackdropFilter: "blur(6px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
            zIndex: 1000,
          }}
        >
          <div
            className="dialog card stack"
            style={{
              maxWidth: 460,
              width: "100%",
              background: "var(--card-bg, #1a1614)",
              color: "var(--fg, #f4f0e6)",
              borderRadius: 20,
              padding: "24px 22px",
              boxShadow: "0 24px 60px rgba(0,0,0,0.5)",
              border: "1px solid rgba(255,255,255,0.1)",
            }}
          >
            <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ margin: 0, fontSize: "1.4rem", letterSpacing: "-0.03em" }}>Tu perfil en el club</h2>
              <button
                type="button"
                className="fp-btn"
                onClick={handleClose}
                aria-label="Cerrar"
                style={{ width: 32, height: 32 }}
              >
                ✕
              </button>
            </div>

            <p className="muted small" style={{ margin: "2px 0 14px 0" }}>
              Tu nombre y tu color son tu sello en cada nota, turno y reseña del grupo.
            </p>

            <form action={action} className="stack" style={{ gap: 16 }}>
              <div>
                <label
                  htmlFor="customDisplayName"
                  style={{ display: "block", fontSize: "0.85rem", fontWeight: 700, marginBottom: 6 }}
                >
                  Nombre o apodo visible
                </label>
                <input
                  id="customDisplayName"
                  name="displayName"
                  type="text"
                  maxLength={40}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  style={{
                    width: "100%",
                    padding: "10px 14px",
                    borderRadius: 12,
                    border: "1px solid rgba(255,255,255,0.2)",
                    background: "rgba(255,255,255,0.06)",
                    color: "inherit",
                    fontSize: "1.05rem",
                  }}
                />
              </div>

              <div>
                <label
                  style={{ display: "block", fontSize: "0.85rem", fontWeight: 700, marginBottom: 8 }}
                >
                  Elige tu color distintivo
                </label>
                <div
                  role="radiogroup"
                  aria-label="Paleta de colores del club"
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(4, 1fr)",
                    gap: 8,
                  }}
                >
                  {PEOPLE_PALETTE.map((c) => {
                    const hexLow = c.c.toLowerCase();
                    const who = takenColors[hexLow];
                    const isSelected = selectedColor === hexLow;
                    const isMine = currentColor.toLowerCase() === hexLow;
                    const isTakenByOther = !!who && !isMine;

                    return (
                      <button
                        key={c.c}
                        type="button"
                        disabled={isTakenByOther}
                        onClick={() => handleColorSelect(c.c)}
                        title={isTakenByOther ? `Usado por ${who}` : c.name}
                        style={{
                          background: c.c,
                          color: c.on,
                          border: isSelected ? "3px solid #fff" : "1px solid rgba(0,0,0,0.2)",
                          outline: isSelected ? `2px solid ${c.c}` : "none",
                          borderRadius: 12,
                          padding: "10px 6px",
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          justifyContent: "center",
                          cursor: isTakenByOther ? "not-allowed" : "pointer",
                          opacity: isTakenByOther ? 0.35 : 1,
                          transform: isSelected ? "scale(1.05)" : "scale(1)",
                          transition: "transform 0.15s ease, box-shadow 0.15s ease",
                          boxShadow: isSelected ? "0 4px 14px rgba(0,0,0,0.35)" : "none",
                        }}
                      >
                        <span style={{ fontWeight: 800, fontSize: "1.1rem" }}>Aa</span>
                        <span
                          style={{
                            fontSize: "0.68rem",
                            fontWeight: 700,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            maxWidth: "100%",
                          }}
                        >
                          {isMine ? "Tuyo" : who ? who.split(" ")[0] : c.name.split(" ")[0]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <input type="hidden" name="color" value={selectedColor} />

              {/* Vista previa en vivo */}
              <div
                style={{
                  background: activePal.c,
                  color: activePal.on,
                  borderRadius: 14,
                  padding: "12px 16px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginTop: 4,
                  transition: "background 0.25s ease, color 0.25s ease",
                }}
              >
                <div>
                  <span style={{ fontSize: "0.75rem", opacity: 0.85, fontWeight: 700 }}>VISTA PREVIA</span>
                  <p style={{ margin: 0, fontWeight: 800, fontSize: "1.2rem" }}>{name || "Tu nombre"}</p>
                </div>
                <span
                  style={{
                    fontSize: "0.85rem",
                    fontWeight: 700,
                    padding: "4px 10px",
                    borderRadius: 20,
                    background: "rgba(0,0,0,0.18)",
                  }}
                >
                  {activePal.name}
                </span>
              </div>

              <div className="row" style={{ justifyContent: "flex-end", gap: 10, marginTop: 8 }}>
                <button type="button" className="btn ghost small" onClick={handleClose}>
                  Cancelar
                </button>
                <PendingButton
                  className="btn small"
                  pendingText="Guardando..."
                  onClick={() => { buzz(12); sfx.kick(); }}
                  style={{
                    background: activePal.c,
                    color: activePal.on,
                    fontWeight: 700,
                  }}
                >
                  Guardar cambios
                </PendingButton>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
