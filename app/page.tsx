import type { Metadata } from "next";
import { preload } from "react-dom";
import Plate from "@/components/ascii/plate";
import Downloads from "@/components/downloads";
import Glyph from "@/components/glyph";
import Leaders from "@/components/leaders";
import Reveal from "@/components/reveal";
import SiteFooter from "@/components/site-footer";
import SiteHeader from "@/components/site-header";
import WordPanel from "@/components/word-panel";
import { elsewhere, suite } from "@/lib/mods";

const contactEmail = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "elliot@aaenz.no";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

/*
 * The two works, one standing on the other: Calx, the language, drawn as a spindle of threads that
 * gives the same answer at every count; Calcite, the server written in it, as a world made chunk by
 * chunk under the players flying over it. The spindle runs into the world.
 */
const works = [
  {
    glyph: "算",
    name: "calx",
    kind: "spindle",
    desc: "A compiled language, exact to the bit.",
    href: "https://calxlang.com",
    host: "CALXLANG.COM",
    label:
      "One stream of work split across a spindle of parallel lanes, doubling and halving, then joined back into one unchanging stream of answers",
    place: "md:left-[5%]",
  },
  {
    glyph: "晶",
    name: "calcite",
    kind: "frontier",
    desc: "A Minecraft server, written in Calx.",
    href: "https://calcitemc.com",
    host: "CALCITEMC.COM",
    label:
      "A world seen from above, sea, sand, forest and mountains decoding chunk by chunk around a red figure flying over it and two others walking, the ground near them bright and ticking together, the ground behind dimming",
    place: "md:right-[5%] md:text-right",
  },
] as const;

export default function Home() {
  // the hero samples this before it can draw, so fetch it with the page rather than after the scripts
  preload("/assets/gen-winged-beams-plate.jpg", { as: "image", fetchPriority: "high" });
  return (
    <>
      <Reveal />
      <SiteHeader />

      {/* the studio, awakening: aaen cut out of wings of light */}
      <section className="relative h-[100svh] min-h-[560px] overflow-hidden bg-void" id="top">
        <Plate
          cell={14}
          cellSm={7}
          className="absolute inset-0"
          kind="hero"
          label="The word aaen cut out of a figure's wings of light, all drawn in kanji"
        />
        <h1 className="sr-only">aaen studios</h1>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-void to-transparent"
        />
        <div className="pointer-events-none absolute inset-x-0 top-[63%] px-5 text-center">
          <p className="inline-block bg-[radial-gradient(ellipse_closest-side,rgba(5,5,5,.9)_55%,rgba(5,5,5,0))] px-12 py-5 font-mono text-[clamp(12px,1.2vw,15px)] uppercase tracking-[.6em] text-bone">
            Software studio
          </p>
        </div>
        <span
          aria-hidden="true"
          className="absolute bottom-[86px] left-1/2 h-[46px] w-px animate-cue bg-gradient-to-b from-bone/90 to-transparent max-sm:hidden"
        />
      </section>

      {/* the index: what the studio makes, one line each, in the order the page shows them */}
      <section className="reveal relative px-5 pb-10 pt-36 sm:px-7" data-reveal id="index">
        <div className="mx-auto max-w-[1240px]">
          <Leaders
            className="m-0 md:ml-[8%]"
            rows={[
              ["AGENTS", "LOOM"],
              ["LANGUAGE", "CALX"],
              ["SERVER", "CALCITE"],
              ["FOUNDATION", "STELLAR"],
              ["SOURCE", "IN THE OPEN"],
            ]}
          />
        </div>
      </section>

      {/* loom: each agent a thread; one that needs you ties loom's knot, in red, until it's allowed */}
      <section className="reveal relative" data-reveal id="loom">
        <div className="relative h-[82vh] min-h-[540px]">
          {/* the plate takes clicks itself: a click allows every knot and plucks a thread */}
          <Plate
            cell={13}
            cellSm={9}
            className="fade-y absolute inset-0"
            kind="threads"
            label="Threads drawn in wave strokes run across the page, one for each agent, crossing over and under one another: one runs in a quick wave carrying the character for writing, one slides a coil with a tool at its middle, one has a loop running along it, and one has tied a red knot, the loom logo, beside a red action, waiting until it is allowed"
            reveal="none"
            ripple={false}
          />
          <a
            className="group absolute inset-x-5 bottom-[6%] mx-auto block max-w-[520px] bg-[radial-gradient(ellipse_closest-side,rgba(5,5,5,.9)_50%,rgba(5,5,5,0))] px-8 py-12 text-center no-underline md:bottom-auto md:top-1/2 md:-translate-y-1/2 md:px-14 md:py-16"
            href="https://loom.rip"
            rel="noreferrer"
            target="_blank"
          >
            <span className="mincho block pb-[.2em] text-[clamp(72px,9vw,144px)] leading-[.9] transition-colors group-hover:text-red">
              loom
              <Glyph>織</Glyph>
            </span>
            <span className="mt-3 block text-balance text-dim">Agents, on your own machines.</span>
            <span className="mono mt-5 block text-bone transition-colors group-hover:text-red">LOOM.RIP ↗</span>
          </a>
        </div>
        <p className="mono relative m-0 -mt-6 pb-4 text-center">
          <a
            className="text-dim transition-colors hover:text-red"
            href="https://github.com/aaen-studios/loom"
            rel="noreferrer"
            target="_blank"
          >
            GITHUB.COM/AAEN-STUDIOS/LOOM ↗
          </a>
        </p>
      </section>

      {/* the two works, one standing on the other: the Calx spindle running into the Calcite world */}
      <section className="reveal relative pt-28" data-reveal id="works">
        {works.map((w, i) => (
          <div className={`relative h-[86vh] min-h-[560px] ${i === 0 ? "mt-2" : "-mt-[16vh]"}`} key={w.name}>
            {/* both plates take clicks themselves: a front through the lanes, a flight across the world */}
            <Plate
              cell={13}
              cellSm={9}
              className="fade-y absolute inset-0"
              kind={w.kind}
              label={w.label}
              ripple={false}
            />
            <a
              className={`group absolute inset-x-5 bottom-[8%] block max-w-[540px] bg-[radial-gradient(ellipse_closest-side,rgba(5,5,5,.92)_58%,rgba(5,5,5,0))] px-8 py-12 no-underline sm:inset-x-7 md:inset-x-auto md:bottom-auto md:top-1/2 md:-translate-y-1/2 md:px-14 md:py-16 ${w.place}`}
              href={w.href}
              rel="noreferrer"
              target="_blank"
            >
              <span className="mincho block pb-[.2em] text-[clamp(64px,8vw,128px)] leading-[.9] transition-colors group-hover:text-red">
                {w.name}
                <Glyph>{w.glyph}</Glyph>
              </span>
              <span className="mt-4 block text-balance text-dim">{w.desc}</span>
              <span className="mono mt-5 block text-bone transition-colors group-hover:text-red">{w.host} ↗</span>
            </a>
          </div>
        ))}
        <p className="mono relative m-0 -mt-6 pb-4 text-center">
          <a
            className="text-dim transition-colors hover:text-red"
            href="https://github.com/ellipog/calx"
            rel="noreferrer"
            target="_blank"
          >
            GITHUB.COM/ELLIPOG/CALX ↗
          </a>
          <span className="text-red/80"> 〜 </span>
          <a
            className="text-dim transition-colors hover:text-red"
            href="https://github.com/ellipog/calcite"
            rel="noreferrer"
            target="_blank"
          >
            CALCITE ↗
          </a>
        </p>
      </section>

      {/* a cross of light over the city */}
      <section className="relative h-[88vh] min-h-[540px] overflow-hidden" id="light">
        <Plate
          cell={13}
          cellSm={9}
          className="fade-y absolute inset-0"
          kind="rays"
          label="A cross of light over a city whose buildings are drawn in kanji"
        />
      </section>

      {/* stellar: the Minecraft work, released as ellipog, over a block world; each part with its links */}
      <section className="reveal relative pt-28" data-reveal id="stellar">
        <div className="relative">
          <div className="relative h-[74vh] min-h-[460px] max-md:h-[58vh]">
            <Plate
              cell={14}
              cellSm={10}
              className="fade-y absolute inset-0"
              kind="world"
              label="A block world in cross-section, every block drawn as its kanji, one red figure walking the surface"
              ripple={false}
            />
            <p className="mono pointer-events-none absolute bottom-[10%] left-5 m-0 text-bone sm:left-7 max-md:hidden">
              CLICK TO MINE <span className="animate-blink text-red">■</span>
            </p>
          </div>
          <div className="max-w-[480px] px-5 pt-4 sm:px-7 md:absolute md:right-[4%] md:top-[6%] md:bg-[radial-gradient(ellipse_closest-side,rgba(5,5,5,.92)_60%,rgba(5,5,5,0))] md:px-14 md:py-14 md:text-right">
            <h2 className="mincho m-0 text-[clamp(60px,7vw,112px)] leading-[.9]">
              stellar
              <Glyph>星</Glyph>
            </h2>
            <p className="m-0 mt-4 text-balance text-dim">Minecraft mods that other mods stand on.</p>
          </div>
        </div>

        {/* the parts, each with where to read it, get it and see its source; the count; ellipog elsewhere */}
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-end justify-between gap-x-8 gap-y-14 px-5 py-16 sm:px-7">
          <Downloads />
          <div className="mono md:text-right">
            <ul className="m-0 list-none space-y-4 p-0">
              {suite.map((m) => (
                <li key={m.name}>
                  <span className="text-bone">
                    <span aria-hidden="true" className="mincho mr-2 text-[13px] text-red">
                      {m.glyph}
                    </span>
                    {m.name.toUpperCase()}
                  </span>
                  <span className="mt-1 block text-faint">
                    {m.links.map(([label, href], i) => (
                      <span key={label}>
                        {i > 0 ? " 〜 " : null}
                        <a className="text-dim transition-colors hover:text-red" href={href} rel="noreferrer" target="_blank">
                          {label} ↗
                        </a>
                      </span>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
            <p className="m-0 mt-10 text-faint">
              {elsewhere.map(([label, href], i) => (
                <span className="whitespace-nowrap" key={label}>
                  {i > 0 ? " 〜 " : null}
                  <a className="transition-colors hover:text-red" href={href} rel="noreferrer" target="_blank">
                    {label} ↗
                  </a>
                </span>
              ))}
            </p>
          </div>
        </div>
      </section>

      {/* the messenger: send word */}
      <section className="relative min-h-[100svh] overflow-hidden" id="word">
        <Plate
          cell={14}
          cellSm={10}
          className="absolute inset-0"
          kind="stream"
          label="Words in kanji streaming away from one small red figure on a curling current"
          options={{ x: 0.74 }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(5,5,5,.96)_0%,rgba(5,5,5,.86)_38%,rgba(5,5,5,.2)_62%,transparent_80%)] max-md:bg-[linear-gradient(180deg,rgba(5,5,5,.2),rgba(5,5,5,.88)_30%,rgba(5,5,5,.88)_75%,rgba(5,5,5,.3))]"
        />
        <div className="relative z-[1] flex min-h-[100svh] items-center px-5 py-28 sm:px-7 md:pl-[8%]">
          <div className="max-w-[640px]">
            <div>
              <WordPanel />
            </div>
            <a
              className="mono mt-8 block text-bone no-underline transition-colors hover:text-red"
              href={`mailto:${contactEmail}`}
            >
              {contactEmail.toUpperCase()}
            </a>
          </div>
        </div>
      </section>

      <SiteFooter />
    </>
  );
}
