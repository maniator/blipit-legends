import { describe, expect, it, vi } from "vitest";

import { useSaveSlotActions } from "./useSaveSlotActions";

describe("useSaveSlotActions", () => {
  it("handleDelete: calls deleteSave with the id", async () => {
    const deleteSave = vi.fn().mockResolvedValue(undefined);
    const { handleDelete } = useSaveSlotActions({ deleteSave });
    handleDelete("save-1");
    expect(deleteSave).toHaveBeenCalledWith("save-1");
  });

  it("handleDelete: calls onDeleted after successful delete", async () => {
    const deleteSave = vi.fn().mockResolvedValue(undefined);
    const onDeleted = vi.fn();
    const { handleDelete } = useSaveSlotActions({ deleteSave, onDeleted });
    handleDelete("save-1");
    await Promise.resolve();
    expect(onDeleted).toHaveBeenCalledWith("save-1");
  });

  it("handleDelete: calls onError when deleteSave rejects", async () => {
    const err = new Error("db error");
    const deleteSave = vi.fn().mockRejectedValue(err);
    const onError = vi.fn();
    const { handleDelete } = useSaveSlotActions({ deleteSave, onError });
    handleDelete("save-1");
    await Promise.resolve();
    await Promise.resolve(); // settle rejection
    expect(onError).toHaveBeenCalledWith("Failed to delete save", err);
  });

  it("handleDelete: uses appLog.error when onError is not provided", async () => {
    const { appLog } = await import("@shared/utils/logger");
    const spy = vi.spyOn(appLog, "error").mockImplementation(() => {});
    const err = new Error("oops");
    const deleteSave = vi.fn().mockRejectedValue(err);
    const { handleDelete } = useSaveSlotActions({ deleteSave });
    handleDelete("save-1");
    await Promise.resolve();
    await Promise.resolve();
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it("handleDelete: does not call onDeleted when deleteSave rejects", async () => {
    const deleteSave = vi.fn().mockRejectedValue(new Error("fail"));
    const onDeleted = vi.fn();
    const onError = vi.fn();
    const { handleDelete } = useSaveSlotActions({
      deleteSave,
      onDeleted,
      onError,
    });
    handleDelete("save-1");
    await Promise.resolve();
    await Promise.resolve();
    expect(onDeleted).not.toHaveBeenCalled();
  });
});
