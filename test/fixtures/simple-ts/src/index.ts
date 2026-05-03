import { greet } from "./service.ts";

export function main(name: string) {
  return greet(name);
}

main("Cortex");
