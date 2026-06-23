import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

type SelectedPinContextValue = {
  /** Id of the pin shown in the floating map card, or null when none. */
  selectedPinId: string | null;
  selectPin: (id: string) => void;
  clearPin: () => void;
};

const SelectedPinContext = createContext<SelectedPinContextValue | null>(null);

export function SelectedPinProvider({ children }: { children: ReactNode }) {
  // Store only the id, not a full copy — the live pin (and its like count) is
  // resolved from PinsProvider so an open card reflects realtime updates.
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);

  const value = useMemo<SelectedPinContextValue>(
    () => ({
      selectedPinId,
      selectPin: setSelectedPinId,
      clearPin: () => setSelectedPinId(null),
    }),
    [selectedPinId],
  );

  return (
    <SelectedPinContext.Provider value={value}>
      {children}
    </SelectedPinContext.Provider>
  );
}

export function useSelectedPin() {
  const ctx = useContext(SelectedPinContext);
  if (!ctx) {
    throw new Error("useSelectedPin must be used within a SelectedPinProvider");
  }
  return ctx;
}
