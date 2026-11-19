import type { Execution, MatchingEngine, Trade } from "../types";
import { matchBucket } from "./bucket";

export const fifoEngine: MatchingEngine = {
  id: "fifo",
  name: "First in, first out",
  match(executions: Execution[]): Trade[] {
    return matchBucket(executions, "fifo");
  },
};

export const lifoEngine: MatchingEngine = {
  id: "lifo",
  name: "Last in, first out",
  match(executions: Execution[]): Trade[] {
    return matchBucket(executions, "lifo");
  },
};
