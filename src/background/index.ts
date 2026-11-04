import { installChartInk } from "./chartink";
import { installEarnings } from "./earnings";
import { installHalal } from "./halal";
import { installBackgroundRouter } from "./utils/router";

installBackgroundRouter();
installEarnings();
installChartInk();
installHalal();
