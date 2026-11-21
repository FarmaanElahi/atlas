import { installBackup } from "./backup";
import { installChartInk } from "./chartink";
import { installEarnings } from "./earnings";
import { installHalal } from "./halal";
import { installIpo } from "./ipo";
import { installBackgroundRouter } from "./utils/router";

installBackgroundRouter();
installEarnings();
installChartInk();
installHalal();
installIpo();
installBackup();
