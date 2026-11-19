import { installChartInkBridge } from "./chartink/chartink-bridge";
import { installEarningsBridge } from "./earnings/earnings-bridge";
import { installHalalBridge } from "./halal/halal-bridge";
import { installIpoBridge } from "./ipo/ipo-bridge";
import { installJournalBridge } from "./journal/journal-bridge";
import { installStorageBridge } from "./storage/storage-bridge";

installStorageBridge();
installEarningsBridge();
installChartInkBridge();
installHalalBridge();
installIpoBridge();
installJournalBridge();
