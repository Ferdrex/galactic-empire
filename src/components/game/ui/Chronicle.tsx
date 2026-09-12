import { useState } from "react";
import { playSfx } from "@/game/audio";
import { buildChronicle } from "@/game/chronicle";
import { useGame } from "@/game/store";
import { Backdrop, Card, ImperialButton, ImperialWindow } from "./chrome";

const W = 1080;
const H = 1350;

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Renders the chronicle as a shareable 1080x1350 PNG — plain Canvas 2D, no library, same
 * "generate it, don't paste an asset" approach as the rest of the game's art. */
function renderChronicleImage(
  chronicle: ReturnType<typeof buildChronicle>,
  seedLabel: string,
): string {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#07060c";
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W / 2, 220, 40, W / 2, 220, 700);
  glow.addColorStop(0, "rgba(212,180,90,0.12)");
  glow.addColorStop(1, "rgba(212,180,90,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  let y = 130;
  ctx.textAlign = "center";
  ctx.fillStyle = "#4ecdc4";
  ctx.font = "600 24px Georgia, serif";
  ctx.fillText("GALACTIC EMPIRE", W / 2, y);

  y += 70;
  ctx.fillStyle = "#d4b45a";
  ctx.font = "700 56px Georgia, serif";
  ctx.fillText(chronicle.titulo.toUpperCase(), W / 2, y);

  y += 60;
  ctx.fillStyle = "#efe6d2";
  ctx.font = "italic 26px Georgia, serif";
  for (const line of wrapText(ctx, chronicle.resumen, W - 200)) {
    y += 38;
    ctx.fillText(line, W / 2, y);
  }

  y += 70;
  ctx.textAlign = "left";
  const gridX = 100;
  const gridW = (W - 200) / 4;
  chronicle.cifras.slice(0, 8).forEach((c, i) => {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const x = gridX + col * gridW;
    const rowY = y + row * 110;
    ctx.fillStyle = "#d4b45a";
    ctx.font = "700 40px Georgia, serif";
    ctx.fillText(c.value, x, rowY);
    ctx.fillStyle = "#948c7a";
    ctx.font = "16px Georgia, serif";
    ctx.fillText(c.label.toUpperCase(), x, rowY + 26);
  });

  y += 260;
  ctx.strokeStyle = "#332d1e";
  ctx.beginPath();
  ctx.moveTo(100, y);
  ctx.lineTo(W - 100, y);
  ctx.stroke();

  y += 50;
  ctx.fillStyle = "#4ecdc4";
  ctx.font = "600 22px Georgia, serif";
  ctx.fillText("MOMENTOS QUE DEFINIERON EL REINADO", 100, y);

  ctx.fillStyle = "#efe6d2";
  ctx.font = "22px Georgia, serif";
  for (const hito of chronicle.hitos.slice(0, 6)) {
    y += 42;
    for (const line of wrapText(ctx, `— ${hito}`, W - 200)) {
      ctx.fillText(line, 100, y);
      y += 32;
    }
  }

  ctx.textAlign = "center";
  ctx.fillStyle = "#5c5648";
  ctx.font = "16px Georgia, serif";
  ctx.fillText(`Universo ${seedLabel}`, W / 2, H - 50);

  return canvas.toDataURL("image/png");
}

export function ChroniclePanel() {
  const j = useGame((s) => s.jugador);
  const close = useGame((s) => s.closeOverlay);
  const [copied, setCopied] = useState(false);
  const chronicle = buildChronicle(j);

  const asText = [
    `${chronicle.titulo} — Universo ${j.seedLabel}`,
    chronicle.resumen,
    "",
    ...chronicle.cifras.map((c) => `${c.label}: ${c.value}`),
    "",
    "Momentos que definieron el reinado:",
    ...chronicle.hitos.map((h) => `— ${h}`),
    ...(chronicle.logros.length ? ["", "Logros:", ...chronicle.logros.map((l) => `— ${l.nombre}: ${l.desc}`)] : []),
  ].join("\n");

  return (
    <Backdrop onClose={close}>
      <ImperialWindow title="Cronica del Imperio" subtitle={chronicle.titulo} onClose={close} wide>
        <p className="mb-3 text-sm leading-relaxed text-fg">{chronicle.resumen}</p>
        <Card title="Cifras del reinado">
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
            {chronicle.cifras.map((c) => (
              <div key={c.label} className="py-0.5">
                <p className="font-display text-lg tabular-nums text-primary">{c.value}</p>
                <p className="text-[10px] tracking-[0.08em] text-muted uppercase">{c.label}</p>
              </div>
            ))}
          </div>
        </Card>
        {chronicle.hitos.length ? (
          <div className="mt-3">
            <Card title="Momentos que definieron el reinado">
              <ul className="space-y-1.5 text-[13px] text-muted">
                {chronicle.hitos.map((h, i) => (
                  <li key={`${h}-${i}`}>— {h}</li>
                ))}
              </ul>
            </Card>
          </div>
        ) : null}
        {chronicle.logros.length ? (
          <div className="mt-3">
            <Card title="Logros">
              <ul className="space-y-1 text-sm">
                {chronicle.logros.map((l) => (
                  <li key={l.nombre} className="text-primary">
                    {l.nombre}
                    <span className="block text-[11px] text-muted">{l.desc}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        ) : null}
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <ImperialButton
            onClick={() => {
              playSfx("click");
              const dataUrl = renderChronicleImage(chronicle, j.seedLabel);
              const a = document.createElement("a");
              a.href = dataUrl;
              a.download = `cronica-${j.seedLabel}.png`;
              a.click();
            }}
          >
            Descargar como imagen
          </ImperialButton>
          <ImperialButton
            tone="cyan"
            onClick={async () => {
              playSfx("click");
              try {
                await navigator.clipboard.writeText(asText);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1800);
              } catch {
                /* clipboard unavailable — the download button still works */
              }
            }}
          >
            {copied ? "Copiado" : "Copiar como texto"}
          </ImperialButton>
        </div>
      </ImperialWindow>
    </Backdrop>
  );
}
