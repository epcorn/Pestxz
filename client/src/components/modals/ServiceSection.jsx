import React from 'react';
import { useFieldArray } from 'react-hook-form';
import { frequencies } from '../../utils/helperFunctions';
import { X } from 'lucide-react';
import Button from "../Button";

function ServiceSection({ allServices, control, register, setValue, watch, locationDetails }) {
  const { fields: serviceFields, append, remove } = useFieldArray({
    control,
    name: "serviceReq"
  });

  const handleServiceChange = (index, serviceId) => {
    const selectedService = allServices.find((s) => s._id === serviceId);
    setValue(`serviceReq.${index}.serviceId`, serviceId);
    setValue(`serviceReq.${index}.serviceName`, selectedService?.serviceName || "");
    setValue(`serviceReq.${index}.scopes`, []);
  };

  const handleScopeToggle = (serviceIndex, scope, isChecked) => {
    const currentScopes = watch(`serviceReq.${serviceIndex}.scopes`) || [];

    if (isChecked) {
      const autoConsumables = (scope.consumables || []).map((con) => ({
        consumableId: con._id,
        consumableName: con.name,
        calibration: "0"
      }));

      setValue(`serviceReq.${serviceIndex}.scopes`, [
        ...currentScopes,
        {
          scopeId: scope._id,
          scopeName: scope.scopeName,
          consumables: autoConsumables
        }
      ]);
    } else {
      setValue(
        `serviceReq.${serviceIndex}.scopes`,
        currentScopes.filter((s) => s.scopeId !== scope._id)
      );
    }
  };

  const handleConsumableToggle = (serviceIndex, scopeId, consumable, isChecked) => {
    const currentScopes = watch(`serviceReq.${serviceIndex}.scopes`) || [];
    const updatedScopes = currentScopes.map((scope) => ({
      ...scope,
      consumables: [...(scope.consumables || [])],
    }));
    const scopeIndex = updatedScopes.findIndex((s) => s.scopeId === scopeId);

    if (scopeIndex === -1) return;

    if (isChecked) {
      updatedScopes[scopeIndex].consumables.push({
        consumableId: consumable._id,
        consumableName: consumable.name,
        calibration: "0"
      });
    } else {
      updatedScopes[scopeIndex].consumables = updatedScopes[scopeIndex].consumables.filter(
        (c) => c.consumableId !== consumable._id
      );
    }

    setValue(`serviceReq.${serviceIndex}.scopes`, updatedScopes);
  };

  return (
    <div className="col-span-3 mt-1 bg-blue-200 p-3 rounded-lg shadow-inner">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-bold text-gray-800">Services Setup</h3>
        <button
          type="button"
          className="px-4 py-1.5 rounded-md bg-blue-800 hover:bg-blue-900 text-white font-medium text-sm transition shadow"
          onClick={() => append({ serviceId: "", serviceName: "", frequency: "", scopes: [], isNew: true })}
        >
          + Add Service
        </button>
      </div>

      <div className="overflow-y-auto max-h-96 space-y-1 pr-1">
        {serviceFields.map((field, index) => {
          const currentServiceId = watch(`serviceReq.${index}.serviceId`);
          const selectedService = allServices.find((s) => s._id === currentServiceId);
          const scopes = selectedService?.scopes || [];
          const selectedScopesData = watch(`serviceReq.${index}.scopes`) || [];

          const isDisabled = Boolean(locationDetails && !field.isNew)

          return (
            <div key={field.id} className="border border-gray-400 rounded-xl p-4 space-y-4 bg-white/80 shadow-sm">

              <div className="grid md:grid-cols-3 gap-3 items-center ">
                <div className="flex gap-2 items-center">
                  <span className="flex-shrink-0 w-6 h-6 flex items-center justify-center bg-gray-800 text-white rounded-full text-xs font-bold">
                    {index + 1}
                  </span>
                  <select
                    className="border w-full bg-white h-10 border-gray-300 rounded-md px-2 text-sm focus:ring-2 focus:ring-blue-500 disabled:cursor-not-allowed"
                    value={currentServiceId || ""}
                    disabled={isDisabled}
                    onChange={(e) => handleServiceChange(index, e.target.value)}
                  >
                    <option value="">Select Service</option>
                    {allServices.map((service) => (
                      <option key={service._id} value={service._id}>
                        {service.serviceName}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    label={<X size={18} />}
                    xs
                    color={"bg-red-700/30"}
                    text={"text-red-600 border"}
                    onClick={() => remove(index)}
                  />
                </div>

                <select
                  {...register(`serviceReq.${index}.frequency`)}
                  className="border bg-white h-10 border-gray-300 rounded-md px-2 text-sm capitalize focus:ring-2 focus:ring-blue-500  disabled:cursor-not-allowed disabled:opacity-75"
                  disabled={isDisabled}
                >
                  <option value="">Select Frequency</option>
                  {frequencies.map((freq) => (
                    <option key={freq} value={freq}>{freq}</option>
                  ))}
                </select>


              </div>

              {scopes.length > 0 && (
                <div className="bg-gray-50 border rounded-lg space-y-1 p-2 max-h-52 overflow-y-auto">
                  {scopes.map((scope) => {
                    const scopeIndex = selectedScopesData.findIndex((s) => s.scopeId === scope._id);
                    const isScopeSelected = scopeIndex !== -1;

                    return (
                      <div key={scope._id} className="border border-gray-400 bg-white rounded-md p-3 space-y-1 shadow-xs">
                        <div className="flex items-center gap-2 border-b pb-1">
                          <input
                            type="checkbox"
                            id={`scope-${index}-${scope._id}`}
                            checked={isScopeSelected}
                            onChange={(e) => handleScopeToggle(index, scope, e.target.checked)}
                            className="rounded text-blue-600 cursor-pointer w-4 h-4"
                          />
                          <label htmlFor={`scope-${index}-${scope._id}`} className="font-semibold text-sm text-gray-800">{scope.scopeName}</label>
                        </div>

                        {isScopeSelected && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 items-center px-2 md:px-5 ">
                            {scope.consumables?.map((consumable) => {
                              const conIndex = selectedScopesData[scopeIndex]?.consumables?.findIndex((c) => c.consumableId === consumable._id);
                              const isConsumableSelected = conIndex !== undefined && conIndex !== -1;

                              return (
                                <div key={consumable._id} className="grid grid-cols-2 outline outline-gray-500 p-1 gap-4 items-center pl-6">
                                  <label className="flex items-center gap-2 text-xs font-medium text-gray-600 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={isConsumableSelected}
                                      onChange={(e) => handleConsumableToggle(index, scope._id, consumable, e.target.checked)}
                                      className="rounded text-blue-500 w-3.5 h-3.5 cursor-pointer"
                                    />
                                    <span>{consumable.name}</span>
                                  </label>

                                  {isConsumableSelected && (
                                    <input
                                      type="text"
                                      placeholder="Calibration"
                                      {...register(`serviceReq.${index}.scopes.${scopeIndex}.consumables.${conIndex}.calibration`)}
                                      className="border border-gray-300 rounded px-2 py-1 text-xs focus:ring-2 focus:ring-blue-500 bg-gray-50"
                                    />
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default ServiceSection;