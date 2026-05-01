import { greet } from "./service";

export function main(name: string) {
  return greet(name);
}

main("Cortex");
