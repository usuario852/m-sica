import Link from "next/link";
import { inkOn } from "@/lib/people";
import type { ArchiveItem } from "@/lib/domain/archive";
import PodiumShareButton from "./PodiumShareButton";

interface ArchivePodiumProps {
  slug: string;
  items: ArchiveItem[];
}

const fmt = (x: number | null) => (x === null ? "–" : Number.isInteger(x) ? String(x) : x.toFixed(1));

export default function ArchivePodium({ slug, items }: ArchivePodiumProps) {
  if (items.length === 0) return null;

  // Items are already sorted by mean desc
  const gold = items[0];
  const silver = items[1];
  const bronze = items[2];
  const rest = items.slice(3);
  const bottom = items.length >= 4 ? items[items.length - 1] : null;

  return (
    <div className="stack" style={{ gap: 28 }}>
      {/* 🏆 Podio Olímpico para los 3 mejores */}
      {gold && (
        <section aria-label="Podio de honor" style={{ marginTop: 8 }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: silver && bronze ? "1fr 1.15fr 1fr" : silver ? "1fr 1.15fr" : "1fr",
              gap: 12,
              alignItems: "end",
              padding: "16px 8px 8px 8px",
            }}
          >
            {/* 🥈 Segundo puesto */}
            {silver && (
              <Link
                href={`/g/${slug}/archive/${silver.cycleId}`}
                className="podium-card card"
                style={{
                  order: 1,
                  padding: 12,
                  borderRadius: 16,
                  textAlign: "center",
                  background: "linear-gradient(180deg, rgba(200,205,215,0.14) 0%, rgba(20,18,17,0.7) 100%)",
                  border: "1px solid rgba(200,205,215,0.35)",
                  textDecoration: "none",
                  color: "inherit",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  transition: "transform 0.2s ease, box-shadow 0.2s ease",
                }}
              >
                <span
                  style={{
                    fontSize: "0.8rem",
                    fontWeight: 800,
                    padding: "3px 10px",
                    borderRadius: 20,
                    background: "rgba(200,205,215,0.25)",
                    color: "#e2e8f0",
                    marginBottom: 8,
                  }}
                >
                  🥈 2.º Puesto
                </span>
                <div style={{ position: "relative", width: "100%", aspectRatio: "1/1", maxWidth: 120 }}>
                  {silver.coverUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={silver.coverUrl}
                      alt=""
                      loading="eager"
                      style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: 12 }}
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div style={{ width: "100%", height: "100%", borderRadius: 12, background: silver.pickerColor }} />
                  )}
                  {silver.mean !== null && (
                    <span
                      style={{
                        position: "absolute",
                        bottom: -8,
                        right: -8,
                        background: silver.pickerColor,
                        color: inkOn(silver.pickerColor),
                        fontWeight: 900,
                        fontSize: "1.1rem",
                        padding: "2px 8px",
                        borderRadius: 10,
                        boxShadow: "0 4px 10px rgba(0,0,0,0.5)",
                      }}
                    >
                      {fmt(silver.mean)}
                    </span>
                  )}
                </div>
                <strong
                  style={{
                    fontSize: "0.95rem",
                    marginTop: 14,
                    display: "block",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    width: "100%",
                  }}
                >
                  {silver.title}
                </strong>
                <span className="small muted" style={{ fontSize: "0.78rem" }}>
                  {silver.artist}
                </span>
                <span
                  className="small"
                  style={{
                    fontSize: "0.72rem",
                    marginTop: 4,
                    color: silver.pickerColor,
                    fontWeight: 700,
                  }}
                >
                  De {silver.pickerName}
                </span>
              </Link>
            )}

            {/* 🥇 Primer puesto (Campeón del Club) */}
            <Link
              href={`/g/${slug}/archive/${gold.cycleId}`}
              className="podium-card card"
              style={{
                order: 2,
                padding: 16,
                borderRadius: 20,
                textAlign: "center",
                background: "linear-gradient(180deg, rgba(255,190,11,0.22) 0%, rgba(20,18,17,0.85) 100%)",
                border: "2px solid rgba(255,190,11,0.6)",
                boxShadow: "0 0 30px rgba(255,190,11,0.25)",
                textDecoration: "none",
                color: "inherit",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                transform: "translateY(-8px)",
                transition: "transform 0.2s ease, box-shadow 0.2s ease",
              }}
            >
              <span
                style={{
                  fontSize: "0.88rem",
                  fontWeight: 900,
                  padding: "4px 14px",
                  borderRadius: 20,
                  background: "#FFBE0B",
                  color: "#15110F",
                  marginBottom: 10,
                  boxShadow: "0 2px 8px rgba(0,0,0,0.3)",
                }}
              >
                👑 1.º Oro Histórico
              </span>
              <div style={{ position: "relative", width: "100%", aspectRatio: "1/1", maxWidth: 150 }}>
                {gold.coverUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={gold.coverUrl}
                    alt=""
                    loading="eager"
                    fetchPriority="high"
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                      borderRadius: 14,
                      boxShadow: "0 8px 24px rgba(0,0,0,0.5)",
                    }}
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div style={{ width: "100%", height: "100%", borderRadius: 14, background: gold.pickerColor }} />
                )}
                {gold.mean !== null && (
                  <span
                    style={{
                      position: "absolute",
                      bottom: -10,
                      right: -10,
                      background: "#FFBE0B",
                      color: "#15110F",
                      fontWeight: 900,
                      fontSize: "1.4rem",
                      padding: "4px 12px",
                      borderRadius: 12,
                      boxShadow: "0 4px 14px rgba(0,0,0,0.5)",
                    }}
                  >
                    {fmt(gold.mean)}
                  </span>
                )}
              </div>
              <strong
                style={{
                  fontSize: "1.1rem",
                  marginTop: 18,
                  display: "block",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                  width: "100%",
                  letterSpacing: "-0.02em",
                }}
              >
                {gold.title}
              </strong>
              <span className="small muted" style={{ fontSize: "0.85rem", fontWeight: 600 }}>
                {gold.artist}
              </span>
              <span
                className="small"
                style={{
                  fontSize: "0.78rem",
                  marginTop: 4,
                  color: gold.pickerColor,
                  fontWeight: 800,
                }}
              >
                Traído por {gold.pickerName}
              </span>
            </Link>

            {/* 🥉 Tercer puesto */}
            {bronze && (
              <Link
                href={`/g/${slug}/archive/${bronze.cycleId}`}
                className="podium-card card"
                style={{
                  order: 3,
                  padding: 12,
                  borderRadius: 16,
                  textAlign: "center",
                  background: "linear-gradient(180deg, rgba(205,127,50,0.14) 0%, rgba(20,18,17,0.7) 100%)",
                  border: "1px solid rgba(205,127,50,0.35)",
                  textDecoration: "none",
                  color: "inherit",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  transition: "transform 0.2s ease, box-shadow 0.2s ease",
                }}
              >
                <span
                  style={{
                    fontSize: "0.8rem",
                    fontWeight: 800,
                    padding: "3px 10px",
                    borderRadius: 20,
                    background: "rgba(205,127,50,0.25)",
                    color: "#fbd38d",
                    marginBottom: 8,
                  }}
                >
                  🥉 3.º Puesto
                </span>
                <div style={{ position: "relative", width: "100%", aspectRatio: "1/1", maxWidth: 120 }}>
                  {bronze.coverUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={bronze.coverUrl}
                      alt=""
                      loading="eager"
                      style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: 12 }}
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div style={{ width: "100%", height: "100%", borderRadius: 12, background: bronze.pickerColor }} />
                  )}
                  {bronze.mean !== null && (
                    <span
                      style={{
                        position: "absolute",
                        bottom: -8,
                        right: -8,
                        background: bronze.pickerColor,
                        color: inkOn(bronze.pickerColor),
                        fontWeight: 900,
                        fontSize: "1.1rem",
                        padding: "2px 8px",
                        borderRadius: 10,
                        boxShadow: "0 4px 10px rgba(0,0,0,0.5)",
                      }}
                    >
                      {fmt(bronze.mean)}
                    </span>
                  )}
                </div>
                <strong
                  style={{
                    fontSize: "0.95rem",
                    marginTop: 14,
                    display: "block",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    width: "100%",
                  }}
                >
                  {bronze.title}
                </strong>
                <span className="small muted" style={{ fontSize: "0.78rem" }}>
                  {bronze.artist}
                </span>
                <span
                  className="small"
                  style={{
                    fontSize: "0.72rem",
                    marginTop: 4,
                    color: bronze.pickerColor,
                    fontWeight: 700,
                  }}
                >
                  De {bronze.pickerName}
                </span>
              </Link>
            )}
          </div>
          <PodiumShareButton slug={slug} gold={gold} silver={silver} bronze={bronze} />
        </section>
      )}

      {/* 📋 Resto del ranking (#4 en adelante) */}
      {rest.length > 0 && (
        <section className="stack-s" aria-label="Resto de la tabla">
          <h3 style={{ fontSize: "1.1rem", fontWeight: 700, margin: "14px 0 6px 0", color: "var(--muted)" }}>
            Posiciones siguientes
          </h3>
          <ol className="month-rest" style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {rest.map((item, idx) => {
              const rank = idx + 4;
              const isLast = bottom && item.cycleId === bottom.cycleId && items.length >= 5;
              return (
                <li key={item.cycleId} style={{ marginBottom: 6 }}>
                  <Link
                    href={`/g/${slug}/archive/${item.cycleId}`}
                    className="month-row"
                    style={{
                      borderRadius: 14,
                      padding: "10px 14px",
                      background: isLast ? "rgba(242, 84, 45, 0.08)" : undefined,
                      border: isLast ? "1px solid rgba(242, 84, 45, 0.25)" : undefined,
                    }}
                  >
                    <span
                      style={{
                        width: 28,
                        fontWeight: 800,
                        fontSize: "0.95rem",
                        color: "var(--muted)",
                        textAlign: "center",
                      }}
                    >
                      #{rank}
                    </span>
                    {item.coverUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.coverUrl}
                        alt=""
                        style={{ width: 48, height: 48, borderRadius: 10, objectFit: "cover" }}
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <span
                        className="tile-ph"
                        style={{ width: 48, height: 48, borderRadius: 10, background: item.pickerColor }}
                      />
                    )}
                    <span className="grow" style={{ minWidth: 0 }}>
                      <strong
                        style={{
                          display: "block",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                          fontSize: "1rem",
                        }}
                      >
                        {item.title}
                      </strong>
                      <span className="small muted">
                        {item.artist} · Lo trajo {item.pickerName}
                        {isLast && <span style={{ color: "#F2542D", marginLeft: 6 }}>🍋 El más polémico</span>}
                      </span>
                    </span>
                    {item.mean !== null && (
                      <span
                        className="tab-inline"
                        style={{
                          background: item.pickerColor,
                          color: inkOn(item.pickerColor),
                          fontWeight: 800,
                          fontSize: "1.05rem",
                          padding: "4px 10px",
                          borderRadius: 8,
                        }}
                      >
                        {fmt(item.mean)}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </div>
  );
}
