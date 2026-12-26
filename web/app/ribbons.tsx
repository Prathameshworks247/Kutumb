import { useEffect, useRef } from "react";

type End = { x: number; y: number; hue: number };

/** Voices on their way from one bubble to another, changing colour as they change language. */
export function Ribbons({ lines, width, height }: { lines: { from: End; to: End }[]; width: number; height: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const shape = JSON.stringify(lines);

  useEffect(() => {
    const context = canvas.current!.getContext("2d")!;
    const scale = Math.min(devicePixelRatio, 2);
    canvas.current!.width = width * scale;
    canvas.current!.height = height * scale;
    context.scale(scale, scale);
    const paths: { from: End; to: End }[] = JSON.parse(shape);
    if (paths.length === 0) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const began = performance.now();
    let frame = 0;

    const draw = (now: number) => {
      const seconds = still ? 1 : (now - began) / 1000;
      context.clearRect(0, 0, width, height);
      context.lineCap = "round";
      for (const { from, to } of paths) {
        const [dx, dy] = [to.x - from.x, to.y - from.y];
        const length = Math.hypot(dx, dy) || 1;
        const reach = Math.min(1, seconds / 0.7); // it sets off from the speaker, then keeps flowing
        // Long ones curve down or sideways, so they pass beside the people in between.
        const side = dx > 0 || (dx === 0 && dy < 0) ? 1 : -1;
        const curve = length > 420 ? length * 0.22 * side : 0;
        const point = (along: number, strand: number) => {
          const middle = Math.sin(along * Math.PI);
          const wave = middle * (7 + strand * 7) * Math.sin((along * length) / 30 - seconds * 7 + strand * 1.3);
          const away = middle * curve + wave;
          return [from.x + dx * along - (dy / length) * away, from.y + dy * along + (dx / length) * away] as const;
        };
        const colour = context.createLinearGradient(from.x, from.y, to.x, to.y);
        colour.addColorStop(0.3, `oklch(0.6 0.19 ${from.hue})`);
        colour.addColorStop(0.7, `oklch(0.6 0.19 ${to.hue})`);
        // White on top reads against both the light bubbles and the dark background.
        [[colour, 2, 3], [colour, 1, 4], ["white", 0, 3]].forEach(([style, strand, thickness]) => {
          context.strokeStyle = style as string | CanvasGradient;
          context.lineWidth = thickness as number;
          context.beginPath();
          for (let step = 0; step <= 80; step++) context.lineTo(...point((step / 80) * reach, strand as number));
          context.stroke();
        });
      }
      if (!still) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [shape, width, height]);

  return <canvas ref={canvas} aria-hidden className="pointer-events-none absolute inset-0 size-full" />;
}
