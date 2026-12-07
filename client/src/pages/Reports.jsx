import { useState } from "react";
import { Button, LoadingSpinner } from "../components";
import { useDailyServiceReportQuery } from "../redux/serviceSlice";
import { saveAs } from "file-saver";
import { useAllClientsQuery } from "@/redux/clientSlice";
import { useGovernanceReportMutation } from "@/redux/adminSlice";

const Reports = () => {
  const [value, setValue] = useState("monthly");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [shouldGenerate, setShouldGenerate] = useState(false);

  const { data: reports, isFetching } = useDailyServiceReportQuery(
    { value, today: date },
    { skip: !shouldGenerate }
  );
  const [triggerGovernanceReport, { isLoading }] = useGovernanceReportMutation();
  const { data: clientsData = [] } = useAllClientsQuery();
  console.log(clientsData)
  const clientOptions = clientsData.map(cl => ({ value: cl._id, label: cl.name }))

  const handleGenerate = () => {
    if (!isFetching) {
      setShouldGenerate(true);
    }
  };

  const handleDownload = (client, url) => {
    if (url) {
      saveAs(url, `${client}_Daily_Report_${value}.xlsx`);
    }
  };

  const handleSelectChange = (e) => {
    setValue(e.target.value);
    setShouldGenerate(false);
  };

  const handleDateChange = (e) => {
    setDate(e.target.value);
    setShouldGenerate(false);
  };

  const generateGovernancereport = async (e) => {
    e.preventDefault();
    const formData = Object.fromEntries(new FormData(e.target));
    if (!formData.id) return;

    try {
      const blob = await triggerGovernanceReport(formData).unwrap();

      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Governance_Report_${formData.date || "Report"}.pptx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Failed to download governance report:", err);
    }
  };

  return (
    <div className="min-h-0 h-[calc(100dvh-7rem)] ">
      <div className="flex flex-col gap-5 justify-center items-center outline p-2">

        <div className="flex flex-col items-center gap-3">
          <h3 className="text-2xl font-semibold mb-4">Daily/Monthly reports</h3>
          {/* Report Type Select */}
          <select
            name="reportType"
            id="reportType"
            className="outline px-4 py-1 rounded-lg"
            value={value}
            onChange={handleSelectChange}
          >
            <option value="monthly">Monthly</option>
            <option value="weekly">Weekly</option>
            <option value="fortnightly">Fortnightly</option>
            <option value="custom">Custom Date</option>
          </select>

          {/* Date Select */}
          <div className="flex flex-col p-2 gap-1">
            <label htmlFor="select-date">Select Date</label>
            <input
              type="date"
              id="select-date"
              className="outline px-2 py-1 rounded"
              value={date}
              onChange={handleDateChange}
            />
          </div>

          {/* Generate Button */}
          <Button
            onClick={handleGenerate}
            label={isFetching ? "Generating..." : "Generate"}
            disabled={isFetching}
          />
        </div>

        {/* Loading Overlay */}
        {isFetching && (
          <div className="w-full h-full bg-black/30 fixed inset-0 flex items-center justify-center">
            <LoadingSpinner />
          </div>
        )}

        {/* Generated Reports & Download Links */}
        {!isFetching && reports?.msg && (
          <div className="flex flex-col items-center gap-3 mt-4">
            <div className="text-center text-2xl font-bold">{reports.msg}</div>

            {reports.files?.length > 0 ? (
              <div className="flex flex-col items-center gap-2 mt-2">
                {reports.files.map(({ client, url }) => (
                  <button
                    key={client}
                    onClick={() => handleDownload(client, url)}
                    disabled={!url}
                    className="text-blue-600 underline disabled:text-gray-400 cursor-pointer"
                  >
                    {url ? `Download — ${client}` : `${client} (Upload failed)`}
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-gray-500">No report files generated.</p>
            )}
          </div>
        )}
      </div>

      <div className="flex justify-center items-center outline rounded-md my-3">
        <form action="" onSubmit={generateGovernancereport}>
          <h3 className="text-2xl font-semibold my-4">Governance Report</h3>
          <div className="flex flex-col md:flex-row md:items-center gap-3 my-4">
            <div className="grid">
              <label htmlFor="">Select Client</label>
              <select className="outline outline-black rounded min-w-32 w-fit px-2 py-1" name="id" id="">
                {clientOptions.map(op => (
                  <option key={op.value} value={op.value}>{op.label}</option>
                ))}
              </select>
            </div>
            <div className="">
              <label>
                <h3>select Month</h3>
                <input className="outline outline-black rounded px-2 py-1" type="month" name="date" id="" />
              </label>
            </div>
          </div>
          <Button type="submit" isLoading={isLoading} label={'Generate'} />
        </form>
      </div>
    </div >
  );
};

export default Reports;