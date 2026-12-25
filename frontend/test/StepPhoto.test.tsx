import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { StepPhoto } from "@/components/venue-wizard/StepPhoto";

const images = vi.hoisted(() => ({ prepareVenueImage: vi.fn() }));
vi.mock("@/lib/venueImages", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/venueImages")>()),
  prepareVenueImage: images.prepareVenueImage,
}));

it("reports that a photo is being processed so the form waits for it", async () => {
  let finish: (image: unknown) => void = () => {};
  images.prepareVenueImage.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
  const onChange = vi.fn();
  const onProcessingChange = vi.fn();
  render(<StepPhoto photo={{ kind: "none" }} disabled={false} onChange={onChange} onProcessingChange={onProcessingChange} />);

  await userEvent.setup().upload(screen.getByLabelText("Vybrat ze zařízení"), new File(["x"], "kurt.png", { type: "image/png" }));
  expect(onProcessingChange.mock.calls).toEqual([[true]]);
  expect(onChange).not.toHaveBeenCalled();

  finish({ fileName: "kurt.png" });
  await vi.waitFor(() => expect(onProcessingChange.mock.calls).toEqual([[true], [false]]));
  expect(onChange).toHaveBeenCalledTimes(1);
});
