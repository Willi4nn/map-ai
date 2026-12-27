"use client";

import { ArrowUpIcon, StopIcon } from "@phosphor-icons/react";
import type { KeyboardEvent, Ref } from "react";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@/components/ui/input-group";

type Props = {
  label: string;
  placeholder: string;
  onSubmit: (text: string) => void;
  generating: boolean;
  onStop?: () => void;
  disabled?: boolean;
  inputRef?: Ref<HTMLTextAreaElement>;
};

function submitOnEnter(event: KeyboardEvent<HTMLTextAreaElement>) {
  // Enter que confirma um acento ou ideograma não envia.
  if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing)
    return;
  event.preventDefault();
  event.currentTarget.form?.requestSubmit();
}

export function Composer({
  label,
  placeholder,
  onSubmit,
  generating,
  onStop,
  disabled = false,
  inputRef,
}: Props) {
  return (
    <form
      className="mx-auto w-full max-w-3xl"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const text = String(new FormData(form).get("texto") ?? "").trim();
        if (generating || disabled || text.length < 2) return;
        onSubmit(text);
        form.reset();
      }}
    >
      <InputGroup className="rounded-[28px] bg-background p-2 shadow-sm">
        <InputGroupTextarea
          ref={inputRef}
          name="texto"
          rows={1}
          maxLength={500}
          autoComplete="off"
          aria-label={label}
          placeholder={placeholder}
          onKeyDown={submitOnEnter}
          className="max-h-48 min-h-10 px-3 md:text-base"
        />
        <InputGroupAddon align="inline-end" className="self-end p-0">
          {generating && onStop ? (
            <InputGroupButton
              key="stop"
              variant="default"
              size="icon-sm"
              className="size-10 rounded-full"
              aria-label="Parar de gerar"
              onClick={onStop}
            >
              <StopIcon weight="fill" aria-hidden />
            </InputGroupButton>
          ) : (
            <InputGroupButton
              key="send"
              type="submit"
              variant="default"
              size="icon-sm"
              className="size-10 rounded-full"
              aria-label="Enviar"
              disabled={disabled || generating}
            >
              <ArrowUpIcon weight="bold" aria-hidden />
            </InputGroupButton>
          )}
        </InputGroupAddon>
      </InputGroup>
    </form>
  );
}
