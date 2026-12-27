/** Para o log: só o nome do erro, porque a mensagem pode trazer texto da pessoa. */
export const errorName = (error: unknown) =>
  error instanceof Error ? error.name : "erro";
