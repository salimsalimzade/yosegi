import { createEffect, createMemo, createSignal, For, flush, onCleanup, onSettled, Show } from "solid-js";
import {
  Button,
  Checkbox,
  CloseIcon,
  Command,
  type CommandAction,
  DatePicker,
  Item,
  Pagination,
  Select,
  Tabs,
  type TabsItem,
  TextField,
  Toaster,
  Tooltip,
  toast,
} from "yosegi-solid";
import { EndGrain } from "../components/end-grain";
import { SiteHeader } from "../components/site-header";
import { storybookDocs } from "../storybook";
import { theme } from "../theme";
import styles from "./home.module.scss";

// Accents to try, each with a shade for either theme that keeps text at 4.5:1.
const accents = {
  matcha: { label: "Matcha", light: "#466a35", dark: "#9cc486" },
  indigo: { label: "Indigo", light: "#2f5ea8", dark: "#8fb3ff" },
  amber: { label: "Amber", light: "#85561a", dark: "#e0b36a" },
  plum: { label: "Plum", light: "#74407f", dark: "#d0a4dc" },
} as const;

type Accent = keyof typeof accents;
type Tab = "all" | "pinned" | "archive";
type Flash = "form" | "calendar" | "tabs";

const visibilities = [
  { value: "private", label: "Private" },
  { value: "team", label: "Shared with team" },
];

// Words the command search types by itself, one after another.
const demoSearches = ["export", "note", "archive", "share"];

const members = [
  { initials: "EC", name: "Emma Clarke", role: "Owner" },
  { initials: "JW", name: "James Walker", role: "Can edit" },
  { initials: "OB", name: "Olivia Bennett", role: "Can read" },
];

const installCommand = "pnpm add yosegi-solid";

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });

function inDays(days: number) {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return date;
}

const prefersReducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// View transitions that take a type, so the page's fade doesn't trigger the theme switch's circle.
const supportsTransitionTypes = () => typeof ViewTransition !== "undefined" && "types" in ViewTransition.prototype;

/** The front page: a short introduction, and live components that answer each other. */
export function Home() {
  const [accent, setAccent] = createSignal<Accent>("matcha");

  const [name, setName] = createSignal("Reading list");
  const [nameTouched, setNameTouched] = createSignal(false);
  const [visibility, setVisibility] = createSignal("private");
  const [weekly, setWeekly] = createSignal(true);
  const [creating, setCreating] = createSignal(false);
  const [project, setProject] = createSignal("");

  const [due, setDue] = createSignal<Date | null>(inDays(3));

  const [tab, setTab] = createSignal<Tab>("all");
  const [counts, setCounts] = createSignal<Record<Tab, number>>({ all: 12, pinned: 3, archive: 27 });
  // Which count went up last; the parity picks one of two identical animations, so each bump replays it.
  const [bump, setBump] = createSignal<{ tab: Tab; times: number }>();

  const [flash, setFlash] = createSignal<Flash>();
  const [shown, setShown] = createSignal(0);
  const [query, setQuery] = createSignal("");
  const [typing, setTyping] = createSignal(!prefersReducedMotion());

  // Timers for what people do, and for the search that types itself; leaving the page stops both.
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const typingTimers = new Set<ReturnType<typeof setTimeout>>();
  const schedule = (set: typeof timers) => (run: () => void, ms: number) => {
    const timer = setTimeout(() => {
      set.delete(timer);
      run();
    }, ms);
    set.add(timer);
    return timer;
  };
  const later = schedule(timers);
  const laterTyping = schedule(typingTimers);
  onCleanup(() => [...timers, ...typingTimers].forEach(clearTimeout));

  const projectName = () => name().trim() || "Untitled";
  const nameMissing = () => !name().trim();
  const accentColor = () => accents[accent()][theme()];

  const notify = (type: "default" | "success" | "error", title: string) => {
    setShown((n) => n + 1);
    if (type === "default") toast(title);
    else toast[type](title);
  };

  let flashTimer: ReturnType<typeof setTimeout> | undefined;
  const flashCard = (card: Flash) => {
    setFlash(card);
    clearTimeout(flashTimer);
    flashTimer = later(() => setFlash(undefined), 1200);
  };

  const addTo = (key: Tab) => {
    setCounts((c) => ({ ...c, [key]: c[key] + 1 }));
    setBump((b) => ({ tab: key, times: (b?.times ?? 0) + 1 }));
    setTab(key);
    flashCard("tabs");
  };

  // The accent goes on the whole document, so floating lists and tooltips pick it up too.
  createEffect(accentColor, (color) => {
    const root = document.documentElement.style;
    for (const token of ["bg-accent", "fg-accent", "border-focus"]) root.setProperty(`--yosegi-color-${token}`, color);
    return () => {
      for (const token of ["bg-accent", "fg-accent", "border-focus"]) root.removeProperty(`--yosegi-color-${token}`);
    };
  });

  // The page cross-fades into the new accent: one view transition, so the browser fades two snapshots
  // instead of repainting every coloured element. Without support, or with reduced motion, it just changes.
  const pickAccent = (key: Accent) => {
    if (key === accent()) return;
    const update = () => {
      setAccent(key);
      flush();
    };
    if (!prefersReducedMotion() && supportsTransitionTypes()) {
      document.startViewTransition({ update, types: ["accent"] });
    } else update();
    notify("success", `Accent changed to ${accents[key].label}`);
  };

  // ------------------------------------------------------------- Install

  const copyInstall = async () => {
    try {
      await navigator.clipboard.writeText(installCommand);
      notify("success", "Install command copied");
    } catch {
      notify("error", "Couldn’t copy. Select the command and copy it yourself.");
    }
  };

  // ---------------------------------------------------------------- Form

  const create = (event: SubmitEvent) => {
    event.preventDefault();
    setNameTouched(true);
    if (nameMissing()) {
      notify("error", "Give the project a name first");
      // The error shows under the field; take people to it.
      (event.currentTarget as HTMLFormElement).querySelector<HTMLInputElement>('input[name="project-name"]')?.focus();
      return;
    }
    const created = projectName();
    const when = due();
    setCreating(true);
    later(() => {
      setCreating(false);
      setProject(created);
      notify("success", when ? `${created} created, due ${day.format(when)}` : `${created} created`);
    }, 1000);
  };

  const reset = () => {
    setName("Reading list");
    setNameTouched(false);
    setVisibility("private");
    setWeekly(true);
  };

  // ------------------------------------------------------------- Command

  const commands: { label: string; shortcut?: string; run: () => void }[] = [
    {
      label: "New note",
      shortcut: "⌘N",
      run: () => {
        addTo("all");
        notify("success", `Note added to ${projectName()}`);
      },
    },
    {
      label: "Pin a note",
      run: () => {
        addTo("pinned");
        notify("success", "Note pinned");
      },
    },
    {
      label: "Set a due date",
      run: () => {
        flashCard("calendar");
        notify("default", "Pick a day in the calendar");
      },
    },
    { label: "Share project", run: () => notify("success", `Link to ${projectName()} copied`) },
    {
      label: "Export as CSV",
      shortcut: "⌘E",
      run: () => {
        setShown((n) => n + 1);
        const id = toast.loading(`Exporting ${projectName()}…`);
        later(() => toast.success("Export ready", { id }), 1500);
      },
    },
    {
      label: "Archive a note",
      run: () => {
        addTo("archive");
        notify("success", "Note archived");
      },
    },
    {
      label: "Rename project",
      run: () => {
        flashCard("form");
        notify("default", "Type a new name in the form");
      },
    },
  ];

  const search = () => query().trim().toLowerCase();
  const matches = (label: string) => !search() || label.toLowerCase().includes(search());
  const heading = () => {
    if (!search()) return "Suggestions";
    const found = commands.filter((c) => matches(c.label)).length;
    return `${found} ${found === 1 ? "result" : "results"}`;
  };

  // The part of a label the search found, in the accent.
  const Highlighted = (props: { text: string }) => {
    const at = () => (search() ? props.text.toLowerCase().indexOf(search()) : -1);
    return (
      // One element, so the row's gap doesn't split the label around the match.
      <span>
        <Show when={at() >= 0} fallback={props.text}>
          {props.text.slice(0, at())}
          <span class={styles.hit}>{props.text.slice(at(), at() + search().length)}</span>
          {props.text.slice(at() + search().length)}
        </Show>
      </span>
    );
  };

  // Rebuilt only when the heading changes; the labels follow the search by themselves.
  const items = createMemo<CommandAction[]>(() =>
    commands.map((command) => ({
      value: command.label,
      label: <Highlighted text={command.label} />,
      shortcut: command.shortcut,
      group: heading(),
      onSelect: command.run,
    })),
  );

  let commandBox: HTMLDivElement | undefined;
  let caret: HTMLSpanElement | undefined;
  const commandInput = () => commandBox?.querySelector<HTMLInputElement>("input") ?? undefined;

  // The typing caret sits where the input's text starts, in the input's own font.
  const placeCaret = () => {
    const input = commandInput();
    if (!input || !commandBox || !caret) return;
    const box = commandBox.getBoundingClientRect();
    const field = input.getBoundingClientRect();
    const style = getComputedStyle(input);
    caret.style.left = `${field.left - box.left + Number.parseFloat(style.paddingLeft)}px`;
    caret.style.top = `${field.top - box.top}px`;
    caret.style.height = `${field.height}px`;
    caret.style.font = style.font;
  };

  onSettled(() => {
    placeCaret();
    const observer = new ResizeObserver(placeCaret);
    if (commandBox) observer.observe(commandBox);
    return () => observer.disconnect();
  });

  // Types into the search the way a person would, so it filters and highlights for real.
  const typeInto = (text: string) => {
    const input = commandInput();
    if (!input) return;
    input.value = text;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  };

  const stopTyping = () => {
    if (!typing()) return;
    setTyping(false);
    typingTimers.forEach(clearTimeout);
    typingTimers.clear();
  };

  // The stop button disappears once pressed, so focus moves to the search, where people can type.
  const stopTypingAndSearch = () => {
    stopTyping();
    commandInput()?.focus();
  };

  onSettled(() => {
    if (!typing()) return;
    let word = 0;
    const type = () => {
      const text = demoSearches[word % demoSearches.length];
      let length = 0;
      const step = () => {
        if (length <= text.length) {
          typeInto(text.slice(0, length++));
          laterTyping(step, 110);
        } else laterTyping(erase, 2600);
      };
      step();
    };
    const erase = () => {
      const current = commandInput()?.value ?? "";
      if (current) {
        typeInto(current.slice(0, -1));
        laterTyping(erase, 45);
      } else if (++word < demoSearches.length) {
        laterTyping(type, 900);
      } else {
        // One pass through the words, then the search keeps still.
        setTyping(false);
      }
    };
    laterTyping(type, 1200);
  });

  // ---------------------------------------------------------------- Tabs

  const TabLabel = (props: { tab: Tab; label: string }) => (
    <>
      {props.label}
      <span
        class={[
          styles.count,
          bump()?.tab === props.tab && (bump()!.times % 2 ? styles["bump-odd"] : styles["bump-even"]),
        ]}
      >
        {counts()[props.tab]}
      </span>
    </>
  );

  const TabPanel = (props: { tab: Tab; text: string }) => (
    <p class={styles.muted}>
      {counts()[props.tab]} {props.text}
    </p>
  );

  const tabs: TabsItem[] = [
    {
      value: "all",
      label: <TabLabel tab="all" label="All" />,
      content: <TabPanel tab="all" text="notes, newest first." />,
    },
    {
      value: "pinned",
      label: <TabLabel tab="pinned" label="Pinned" />,
      content: <TabPanel tab="pinned" text="pinned notes stay at the top." />,
    },
    {
      value: "archive",
      label: <TabLabel tab="archive" label="Archive" />,
      content: <TabPanel tab="archive" text="archived notes. Nothing is deleted." />,
    },
  ];

  onSettled(() => {
    // Outside the render, where writing state is always allowed.
    queueMicrotask(() => notify("success", "Everything here is live. Try the command search."));
  });

  return (
    <div class={styles.root}>
      <SiteHeader />

      <main id="main" class={styles.main}>
        <section class={styles.intro} aria-labelledby="intro-title">
          <h1 id="intro-title" class={styles.title}>
            Small, plain pieces that fit together.
          </h1>
          <p class={styles.lead}>
            Accessible components for SolidJS, styled with CSS custom properties you can override. Every panel here is
            the published package, wired to the others.
          </p>
          <div class={styles.actions}>
            <Button
              as="a"
              href={storybookDocs("guides-getting-started")}
              target="_blank"
              rel="noopener noreferrer"
              size="lg"
              label="Get started"
            />
            <Button as="a" href="/examples" size="lg" variant="outline" label="See examples" />
          </div>

          <div class={styles.install}>
            <code translate="no">{installCommand}</code>
            <Button variant="ghost" size="sm" label="Copy" aria-label="Copy install command" onClick={copyInstall} />
          </div>

          <div class={styles.accents} role="group" aria-labelledby="accent-label">
            <span id="accent-label" class={styles["accents-label"]}>
              Accent colour
            </span>
            <div class={styles["accents-row"]}>
              <For each={Object.keys(accents) as Accent[]}>
                {(key) => (
                  <button
                    type="button"
                    class={styles.swatch}
                    style={{ background: accents[key][theme()] }}
                    aria-pressed={accent() === key ? "true" : "false"}
                    aria-label={accents[key].label}
                    title={accents[key].label}
                    onClick={() => pickAccent(key)}
                  />
                )}
              </For>
              <span class={styles["accent-name"]}>{accents[accent()].label}</span>
              <code class={styles.hex} translate="no">
                {accentColor()}
              </code>
            </div>
          </div>
        </section>

        {/* One block of glued panels. The seams of the lower board fall between those of the upper one. */}
        <section class={styles.block} aria-label="Live components">
          <EndGrain class={styles.grain} accent={accent()} color={(key) => accents[key as Accent][theme()]} />

          <div class={[styles.board, styles["board-a"]]}>
            <form
              class={styles.panel}
              data-flash={flash() === "form" ? "" : undefined}
              aria-labelledby="create-project"
              novalidate
              onSubmit={create}
            >
              <PanelHead
                id="create-project"
                title="Create a project"
                parts={[
                  ["TextField", "forms-textfield"],
                  ["Select", "forms-select"],
                  ["Checkbox", "forms-checkbox"],
                  ["Button", "actions-button"],
                ]}
              />
              <TextField
                label="Project name"
                name="project-name"
                autocomplete="off"
                value={name()}
                onChange={setName}
                onFocusOut={() => setNameTouched(true)}
                description="Shown at the top of every page."
                errorMessage={nameTouched() && nameMissing() ? "Give the project a name." : undefined}
              />
              <Select
                label="Visibility"
                options={visibilities}
                value={visibility()}
                onChange={(value) => {
                  setVisibility(value);
                  notify("success", `Visibility: ${visibilities.find((v) => v.value === value)?.label}`);
                }}
              />
              <Checkbox
                label="Send a weekly summary"
                checked={weekly()}
                onChange={(on) => {
                  setWeekly(on);
                  notify("success", on ? "Weekly summary turned on" : "Weekly summary turned off");
                }}
              />
              <div class={styles.footer}>
                <Button variant="ghost" label="Reset" onClick={reset} />
                <Button type="submit" label="Create project" loading={creating()} loadingText="Creating…" />
              </div>
            </form>

            <section
              class={styles.panel}
              data-wood="light"
              data-flash={flash() === "calendar" ? "" : undefined}
              aria-labelledby="due-date"
            >
              <PanelHead id="due-date" title="Set a due date" parts={[["DatePicker", "forms-datepicker"]]} />
              <DatePicker
                locale="en-GB"
                value={due()}
                onChange={(date) => {
                  setDue(date);
                  if (date) notify("success", `Due date set to ${day.format(date)}`);
                }}
              >
                <DatePicker.Label>Due date</DatePicker.Label>
                <DatePicker.Control>
                  <DatePicker.Input />
                </DatePicker.Control>
                {/* The calendar stays open here, so it sits in the panel instead of floating. */}
                <div class={styles.calendar}>
                  <DatePicker.Header>
                    <DatePicker.PrevTrigger />
                    <DatePicker.Heading />
                    <DatePicker.NextTrigger />
                  </DatePicker.Header>
                  <DatePicker.Grid />
                </div>
              </DatePicker>
            </section>

            <section class={styles.panel} aria-labelledby="run-command">
              <PanelHead
                id="run-command"
                title="Run a command"
                parts={[["Command", "navigation-command"]]}
                action={typing() ? { label: "Stop typing", onClick: stopTypingAndSearch } : undefined}
              />
              <div
                ref={commandBox}
                class={styles.command}
                data-typing={typing() ? "" : undefined}
                onInput={(event) => setQuery((event.target as HTMLInputElement).value)}
                onPointerDown={stopTyping}
                onFocusIn={(event) => {
                  if (event.isTrusted) stopTyping();
                }}
              >
                <Command items={items()} empty={`No commands match “${query().trim()}”.`} />
                <span ref={caret} class={styles.caret} aria-hidden="true">
                  <span class={styles.ghost}>{query()}</span>
                </span>
              </div>
            </section>
          </div>

          <div class={[styles.board, styles["board-b"]]}>
            <section class={styles.panel} data-wood="light" aria-labelledby="notifications">
              <PanelHead
                id="notifications"
                title="Notifications"
                parts={[["Toast", "feedback-toast"]]}
                status={`${shown()} shown`}
              />
              <p class={styles.empty}>Nothing yet. Run a command or change a field to send one.</p>
              <Toaster
                class={styles.toaster}
                position="top-left"
                duration={Number.POSITIVE_INFINITY}
                aria-label="Notifications from this page"
              />
            </section>

            <section class={styles.panel} data-flash={flash() === "tabs" ? "" : undefined} aria-labelledby="notes">
              <PanelHead
                id="notes"
                title="Notes"
                parts={[
                  ["Tabs", "navigation-tabs"],
                  ["Pagination", "navigation-pagination"],
                ]}
              />
              <Tabs
                class={styles.tabs}
                aria-label="Notes"
                value={tab()}
                onChange={(value) => setTab(value as Tab)}
                tabs={tabs}
              />
              <Pagination
                class={styles.pagination}
                count={8}
                defaultPage={1}
                showLabels={false}
                aria-label="Note pages"
              />
            </section>

            <section class={[styles.panel, styles.members]} data-wood="light" aria-labelledby="members">
              <PanelHead
                id="members"
                title="Members"
                parts={[
                  ["Item", "layout-item"],
                  ["Tooltip", "overlays-tooltip"],
                ]}
                status={project() ? `In ${project()}` : undefined}
              />
              <div class={styles["member-list"]}>
                <For each={members}>
                  {(member) => (
                    <Item
                      size="sm"
                      media={member.initials}
                      mediaVariant="avatar"
                      title={member.name}
                      description={member.role}
                      actions={
                        member.role !== "Owner" && (
                          <Tooltip
                            trigger={{
                              icon: <CloseIcon />,
                              variant: "ghost",
                              size: "sm",
                              "aria-label": `Remove ${member.name}`,
                              onClick: () => notify("error", `Only the owner can remove ${member.name.split(" ")[0]}`),
                            }}
                            content="Remove from project"
                          />
                        )
                      }
                    />
                  )}
                </For>
              </div>
            </section>
          </div>
        </section>
      </main>
    </div>
  );
}

/** A panel's heading, the components it's built with (each a link to its docs), and its status or an action. */
function PanelHead(props: {
  id: string;
  title: string;
  parts: [name: string, docs: string][];
  status?: string;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div class={styles.head}>
      <div class={styles["head-text"]}>
        <h2 id={props.id} class={styles["panel-title"]}>
          {props.title}
        </h2>
        <p class={styles.parts}>
          Built with{" "}
          <For each={props.parts}>
            {(part, i) => (
              <>
                {i() === 0 ? "" : i() === props.parts.length - 1 ? " and " : ", "}
                <a href={storybookDocs(part[1])} target="_blank" rel="noopener noreferrer">
                  {part[0]}
                </a>
              </>
            )}
          </For>
        </p>
      </div>
      <Show when={props.action}>
        {(action) => <Button variant="ghost" size="sm" label={action().label} onClick={action().onClick} />}
      </Show>
      <Show when={props.status}>
        {(status) => (
          <span class={styles.status} title={status()}>
            {status()}
          </span>
        )}
      </Show>
    </div>
  );
}
