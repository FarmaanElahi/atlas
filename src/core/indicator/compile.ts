import type { IndicatorScript } from "./store";

export type Study = any;

/**
 * The source is one `createStudy` function definition. Evaluate it as an
 * expression so the function itself is the result, then call it with the chart's
 * PineJS runtime. Nothing is appended to the user's source.
 */
export function compileScript(script: IndicatorScript, PineJS: any): Study | null {
  try {
    const createStudy = new Function(`return (\n${script.source}\n)`)();
    const study = createStudy(PineJS);

    if (!study?.metainfo?.id || !Object.prototype.hasOwnProperty.call(study, "constructor")) {
      console.warn(
        `[atlas:indicators] "${script.name}" did not return a study with metainfo.id and a constructor.`,
      );
      return null;
    }

    return study;
  } catch (error) {
    console.warn(`[atlas:indicators] "${script.name}" did not compile:`, error);
    return null;
  }
}

/** Build the studies Atlas contributes to the chart's indicator getter. */
export function buildStudies(scripts: IndicatorScript[], PineJS: any): Study[] {
  const studies: Study[] = [];
  const ids = new Set<string>();

  for (const script of scripts) {
    if (!script.enabled) continue;

    const study = compileScript(script, PineJS);
    if (!study) continue;

    const id = String(study.metainfo.id);
    if (ids.has(id)) {
      console.warn(`[atlas:indicators] Duplicate study id "${id}" in "${script.name}".`);
      continue;
    }

    ids.add(id);
    studies.push(study);
  }

  return studies;
}
