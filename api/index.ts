import { defaultHandleRequest } from "../src/app.js";
import { createNodeHandler } from "../src/node-adapter.js";

export default createNodeHandler(defaultHandleRequest);
