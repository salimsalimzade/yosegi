import { createEffect, createUniqueId, For, untrack } from "solid-js";
import { kikkoTile } from "./kikko";
import styles from "./end-grain.module.scss";

const tile = kikkoTile(56);

const prefersReducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

interface EndGrainProps {
  /** Which accent is picked. A new one is laid over the old one, left to right. */
  accent: string;
  /** The colour of an accent in the current theme. */
  color: (accent: string) => string;
  class?: string;
}

/**
 * A strip of kikkō marquetry, cut from six woods: four of the kit's colour tokens, a reddish wood
 * mixed from two of them, and the accent. It changes with the theme and the accent like everything else.
 * It's decoration, hidden from assistive tech.
 */
export function EndGrain(props: EndGrainProps) {
  let base: SVGSVGElement | undefined;
  let cut: HTMLDivElement | undefined;
  let stain: HTMLDivElement | undefined;
  let shown = untrack(() => props.accent);

  // The new accent sweeps in over the old one, which waits underneath until it's covered. Only
  // transforms move: the cut slides in from the left while the stain inside slides back just as
  // far, so the pattern stays still and only the cut's edge travels.
  createEffect(
    () => props.accent,
    (accent) => {
      const previous = shown;
      shown = accent;
      if (accent === previous || !base || !cut || !stain || prefersReducedMotion()) return;
      // The old colour, once: the base is only seen during the sweep, so it needn't follow the theme.
      base.style.setProperty(
        "--grain-accent",
        untrack(() => props.color(previous)),
      );
      const timing = { duration: 480, easing: "cubic-bezier(0.2, 0, 0, 1)" };
      for (const element of [cut, stain]) for (const animation of element.getAnimations()) animation.cancel();
      cut.animate({ transform: ["translateX(-100%)", "translateX(0)"] }, timing);
      stain.animate({ transform: ["translateX(100%)", "translateX(0)"] }, timing);
    },
  );

  const sheet = (id: string) => (
    <>
      <defs>
        <pattern id={id} width={tile.width} height={tile.height} patternUnits="userSpaceOnUse">
          <For each={tile.pieces}>
            {(piece) => <polygon class={styles[`wood-${piece.wood}`]} points={piece.points} />}
          </For>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </>
  );

  // The same trick shaves the whole strip in when the page loads, in CSS.
  return (
    <div class={[styles.root, props.class]} aria-hidden="true">
      <div class={[styles.cut, styles.shave]}>
        <div class={[styles.uncut, styles.unshave]}>
          <svg ref={base} class={styles.sheet}>
            {sheet(createUniqueId())}
          </svg>
          <div ref={cut} class={styles.cut}>
            <div ref={stain} class={styles.uncut} style={{ "--grain-accent": props.color(props.accent) }}>
              <svg class={styles.sheet}>{sheet(createUniqueId())}</svg>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
