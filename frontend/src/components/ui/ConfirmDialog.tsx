import type { ReactNode } from "react";
import { TriangleExclamationPoint } from "lucide-react";

import { Button } from "./Button";
import { Modal } from "./Modal";

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  children,
  confirmLabel = "Delete",
  cancelLabel = "Cancel",
  isPending = false,
  error,
  tone = "danger",
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  children?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  isPending?: boolean;
  error?: string | null;
  tone?: "danger" | "primary";
}) {
  return (
    <Modal
      open={open}
      onClose={() => {
        if (!isPending) onClose();
      }}
      title={title}
      size="sm"
      footer={
        <>
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={isPending}
          >
            {cancelLabel}
          </Button>
          <Button
            variant={tone === "danger" ? "danger" : "primary"}
            onClick={onConfirm}
            loading={isPending}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex gap-3">
        <span
          className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
            tone === "danger"
              ? "bg-crimson-soft text-crimson"
              : "bg-brand-soft text-brand"
          }`}
        >
          <TriangleExclamationPoint size={18} />
        </span>
        <div className="space-y-2 text-sm text-text-secondary">
          <p>{description}</p>
          {children}
          {error ? (
            <p className="font-medium text-crimson" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}
