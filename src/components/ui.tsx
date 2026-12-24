import * as D from "@radix-ui/react-dialog";
import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import { twMerge } from "tailwind-merge";
import { X } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
const variants = cva("btn inline-flex items-center justify-center gap-2", {
  variants: {
    variant: {
      default: "primary",
      outline: "outline-btn",
      ghost: "ghost",
      danger: "danger",
    },
  },
  defaultVariants: { variant: "default" },
});
export function Button({
  variant,
  asChild,
  className,
  ...props
}: ComponentProps<"button"> & {
  variant?: "default" | "outline" | "ghost" | "danger";
  asChild?: boolean;
}) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp className={twMerge(variants({ variant }), className)} {...props} />
  );
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  return (
    <D.Root open onOpenChange={(o) => !o && close()}>
      <D.Portal>
        <D.Overlay className="overlay" />
        <D.Content aria-describedby={undefined} className="modal">
          <div className="between mb-5">
            <D.Title>{title}</D.Title>
            <D.Close className="icon" aria-label="ปิด">
              <X />
            </D.Close>
          </div>
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
