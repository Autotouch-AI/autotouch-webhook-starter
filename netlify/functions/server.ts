import { defaultHandleRequest } from "../../src/app.js";

export default async function handler(request: Request): Promise<Response> {
  return defaultHandleRequest(request);
}
