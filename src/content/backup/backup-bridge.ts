import { installPageBridgeHandler } from "../bridge/page-bridge";
import { requestBackground } from "../background/runtime-client";
import {
  BACKUP_REQUEST,
  BACKUP_RESPONSE,
  BACKUP_RPC_TIMEOUT_MS,
  isBackupRequest,
} from "@atlas/core/lib/backup/protocol";

/** Content-script side of the Google Drive backup API. */
export function installBackupBridge(): () => void {
  return installPageBridgeHandler({
    requestType: BACKUP_REQUEST,
    responseType: BACKUP_RESPONSE,
    handle(request) {
      if (!isBackupRequest(request)) throw new Error("Invalid backup request");
      return requestBackground(`backup/${request.action}`, request.payload, BACKUP_RPC_TIMEOUT_MS);
    },
  });
}
