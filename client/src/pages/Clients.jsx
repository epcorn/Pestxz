import { Link } from "react-router-dom";
import { AlertMessage, Button, Loading } from "../components";
import { DeleteModal, NewClientModal } from "../components/modals";
import { useAllClientsQuery, useDeleteClientMutation } from "../redux/clientSlice";
import { toast } from "react-toastify";
import { useSelector, useDispatch } from "react-redux";
import { toggleModal } from "../redux/helperSlice";
import { MdAddCircle } from "react-icons/md";
import Headers from "../components/Headers";
import { useState } from "react";
import Pagination from "./Pagination";

const Clients = () => {
  const dispatch = useDispatch();
  const { isModalOpen, user } = useSelector((store) => store.helper);
  const [page, setPage] = useState(1)
  const { data, isLoading, isFetching, error } = useAllClientsQuery({ limit: 10, page: 1 });
  const [deleteClient, { isLoading: deleteLoading }] = useDeleteClientMutation();

  const handleDelete = async () => {
    try {
      await deleteClient(isModalOpen.delete.id).unwrap();
      toast.success(`${isModalOpen.delete.name} deleted successfully`);
      dispatch(
        toggleModal({ name: "delete", status: { id: null, name: null } })
      );
    } catch (error) {
      console.log(error);
      toast.error(error?.data?.msg || error.error);
    }
  };

  const pages = Array.from({ length: data?.pages }, (_, index) => index + 1);
  console.log(pages)
  return (
    <div className="max-w-7xl mx-auto px-0 pb-6 max-h-full overflow-auto">
      <div className="sticky top-0 bg-slate-100">
        <Headers header={"Client Registry"} user={user} />
      </div>

      <NewClientModal />
      {isLoading || isFetching ? (
        <div className="py-12 flex justify-center items-center">
          <Loading />
        </div>
      ) : error ? (
        <div className="my-4">
          <AlertMessage>{error?.data?.msg || error.error}</AlertMessage>
        </div>
      ) : data?.clients?.length > 0 ? (
        /* MAIN DATA VIEW TABLE CONTAINER */
        <div className="overflow-x-auto overflow-y-auto rounded-lg border border-neutral-400 bg-white shadow-sm max-h-full">
          <table className="w-full text-left border-collapse">
            {/* TABLE HEADER */}
            <thead className="bg-neutral-300 border-b border-neutral-200 text-xs font-bold uppercase tracking-wider text-neutral-500 sticky top-0 z-10">
              <tr>
                <th className="py-3 px-4 min-w-sm">Client Name</th>
                <th className="py-3 px-4 min-w-xl">Address</th>
                <th className="py-3 px-4 w-32 text-center">Contract No.</th>
                <th className="py-3 px-4 w-44 text-center">Action</th>
              </tr>
            </thead>

            {/* TABLE BODY */}
            <tbody className="divide-y divide-neutral-400 text-sm text-neutral-700">
              {data?.clients?.map((client) => (
                <tr
                  key={client._id}
                  className="hover:bg-neutral-50 transition-colors"
                >
                  {/* A. Client Name */}
                  <td className="py-2 px-4 align-middle font-semibold md:font-bold text-neutral-500">
                    {client.name}
                  </td>

                  {/* B. Address */}
                  <td className="py-2 px-4 align-middle">
                    <p
                      className="wrap-break-word text-neutral-600 font-bold text-xs md:text-sm line-clamp-2 md:line-clamp-none"
                      title={client.address}
                    >
                      {client.address}
                    </p>
                  </td>

                  {/* C. Contract No */}
                  <td className="py-2 px-4 align-middle text-center whitespace-nowrap">
                    <span className="font-mono text-xs md:text-sm bg-neutral-50 md:bg-transparent px-2 py-0.5 md:p-0 rounded border border-neutral-300 md:border-none">
                      {client.contractNo || "—"}
                    </span>
                  </td>

                  {/* D. Action */}
                  <td className="py-2 px-4 align-middle text-center whitespace-nowrap">
                    <div className="flex justify-center items-center gap-2">
                      {client.name !== "EPCORN" ? (
                        <>
                          <Link to={`/dashboard/client/${client._id}`}>
                            <Button
                              label="Details"
                              small
                              color="bg-neutral-800 text-white hover:bg-neutral-900"
                            />
                          </Link>
                          <DeleteModal
                            label=""
                            title="Delete Client"
                            id={{ id: client._id, name: client.name }}
                            handleDelete={handleDelete}
                            isLoading={deleteLoading}
                          />
                        </>
                      ) : (
                        <span className="text-neutral-400 text-xs italic font-medium tracking-wide">
                          System Protected
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="text-center py-12 border-2 border-dashed border-neutral-200 rounded-xl bg-white">
          <p className="text-sm text-neutral-500">
            No client data found records inside registry.
          </p>
        </div>
      )}


      <Pagination page={pages} setPage={setPage} totalPages={data?.pages} />
    </div>
  );
};

export default Clients;
