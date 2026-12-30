import { nativeTools } from "./native";
import { planningTools } from "./planning";
import { domainTools } from "./domain";
import { showTools } from "./show";

/** Everything SAGE can do, for whichever way it was asked. */
export const allTools = { ...nativeTools, ...planningTools, ...domainTools, ...showTools };
