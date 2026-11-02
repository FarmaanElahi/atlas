import { installChartInk } from "./chartink";
import { installEarnings } from "./earnings";
import { installBackgroundRouter } from "./utils/router";

installBackgroundRouter();
installEarnings();
installChartInk();
