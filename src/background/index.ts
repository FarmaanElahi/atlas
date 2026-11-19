import { installChartInk } from "./chartink";
import { installEarnings } from "./earnings";
import { installHalal } from "./halal";
import { installIpo } from "./ipo";
import { installJournal } from "./journal";
import { installBackgroundRouter } from "./utils/router";

installBackgroundRouter();
installEarnings();
installChartInk();
installHalal();
installIpo();
installJournal();
