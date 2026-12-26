import { useDispatch } from "react-redux";
import { toggleModal } from "../redux/helperSlice";

const labels = {
  floor: "Floor",
  location: "Location",
  subLocation: "Sub location",
};

const formatName = (value) => {
  if (typeof value === "string") return value;
  if (value?.productName) return value.productName;
  if (value?.service) return `${value.service}${value.scope ? ` — ${value.scope}` : ""}`;
  if (value?.scope) return value.scope;
  return "N/A";
};

function ChangeValue({ diff, field }) {
  const change = diff[field];
  if (!change) return null;

  return (
    <p className="flex gap-2 text-xs">
      <strong className="w-24">{labels[field]}:</strong>
      <span className="bg-red-100 px-1 line-through">{change.from || "N/A"}</span>
      <span>→</span>
      <span className="bg-green-100 px-1">{change.to || "N/A"}</span>
    </p>
  );
}

function History({ loc }) {
  const dispatch = useDispatch();

  return (
    <section className="fixed inset-0 z-50 w-full h-full bg-black/30 overflow-y-auto p-4 flex justify-center items-start">
      <div className="w-full max-w-4xl bg-white p-5 rounded-2xl my-8 space-y-4">
        <div className="flex justify-between items-center">
          <h3 className="text-2xl font-bold">
            Changes on Location: {loc.location || "N/A"}
          </h3>
          <button
            type="button"
            aria-label="Close history"
            className="outline leading-none rounded-full w-7 h-7 text-red-500 font-bold"
            onClick={() => dispatch(toggleModal({ name: "changes", status: false }))}
          >
            X
          </button>
        </div>

        {!loc?.changes?.length ? (
          <p className="text-center text-gray-500 py-8">No location changes found.</p>
        ) : (
          [...loc.changes].reverse().map((change, index) => {
            const diff = change.diff || {};
            const arrayDiffs = [
              ["servicesAdded", "Services added", "text-gray-700"],
              ["servicesRemoved", "Services removed", "text-red-700"],
              ["serviceAdded", "Services added", "text-gray-700"],
              ["serviceRemoved", "Services removed", "text-red-700"],
              ["scopesAdded", "Scopes added", "text-gray-700"],
              ["scopesRemoved", "Scopes removed", "text-red-700"],
              ["consumablesAdded", "Consumables added", "text-gray-700"],
              ["consumablesRemoved", "Consumables removed", "text-red-700"],
              ["productsAdded", "Products added", "text-gray-700"],
              ["productsRemoved", "Products removed", "text-red-700"],
              ["productRemoved", "Products removed", "text-red-700"],
            ];

            return (
              <div key={change.changedAt || index} className="grid grid-cols-6 border border-gray-200 rounded-lg overflow-hidden">
                <div className="bg-red-100 p-3 col-span-2 text-sm space-y-1">
                  <p><strong>User ID: </strong>{change.changedBy_id || "N/A"}</p>
                  <p><strong>User name: </strong>{change.changedBy_user || "Unknown"}</p>
                  <p><strong>Date: </strong>{change.changedAt ? new Date(change.changedAt).toLocaleString() : "N/A"}</p>
                  {change.reason && (
                    <p className="outline-1 outline-red-300 px-2 rounded py-1 mt-2 bg-white text-xs">
                      <strong>Reason: </strong>{change.reason}
                    </p>
                  )}
                </div>

                <div className="bg-gray-100 p-3 col-span-4 text-sm space-y-2">
                  {["floor", "location", "subLocation"].some((field) => diff[field]) && (
                    <div className="space-y-1 bg-white p-2 rounded border border-gray-200">
                      <ChangeValue diff={diff} field="floor" />
                      <ChangeValue diff={diff} field="location" />
                      <ChangeValue diff={diff} field="subLocation" />
                    </div>
                  )}

                  {arrayDiffs.map(([field, label, color]) =>
                    diff[field]?.length ? (
                      <p key={field} className={color}>
                        <strong>{label}: </strong>
                        {diff[field].map(formatName).join(", ")}
                      </p>
                    ) : null,
                  )}

                  {diff.calibrationChanges?.length > 0 && (
                    <div className="pt-1 border-t border-gray-200">
                      <strong className="block mb-1 text-xs text-gray-600">Calibration changed:</strong>
                      {diff.calibrationChanges.map((cal, calIndex) => (
                        <p key={`${cal.consumable}-${calIndex}`} className="flex gap-3 text-xs items-center bg-white p-1 rounded">
                          <span className="font-semibold flex-1">
                            {cal.service ? `${cal.service} — ${cal.scope} — ` : ""}{cal.consumable}
                          </span>
                          <span className="bg-red-200 px-1 line-through">{cal.from}</span>
                          <span>→</span>
                          <span className="bg-green-100 px-1">{cal.to}</span>
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}

export default History;
