import type { Execution, MatchingEngine, Trade } from "../types";
import { matchBucket } from "./bucket";

export const wavgEngine: MatchingEngine = {
  id: "wavg",
  name: "Weighted average cost",
  match(executions: Execution[]): Trade[] {
    return matchBucket(executions, "wavg");
  },
};
