import { installChartInkBridge } from "./chartink/chartink-bridge";
import { installEarningsBridge } from "./earnings/earnings-bridge";
import { installHalalBridge } from "./halal/halal-bridge";
import { installStorageBridge } from "./storage/storage-bridge";

installStorageBridge();
installEarningsBridge();
installChartInkBridge();
installHalalBridge();
