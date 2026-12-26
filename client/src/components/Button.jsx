import LoadingSpinner from "./LoadingSpinner";

const Button = ({
  label,
  onClick,
  type = "button",
  disabled,
  small,
  xs,
  color = "bg-blue-500",
  height,
  width = "w-fit",
  text = "text-white",
  isLoading,
}) => {
  const sizeClasses = xs
    ? "text-xs p-1 font-medium"
    : small
    ? "text-sm px-2 font-medium h-7"
    : "text-base px-4 font-semibold h-8";

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || isLoading}
      className={`
        inline-flex items-center justify-center gap-1.5 shrink-0
        disabled:opacity-70 disabled:cursor-not-allowed
        rounded-lg cursor-pointer leading-none hover:opacity-80 transition m-1 shadow
        ${text}
        ${width}
        ${color}
        ${sizeClasses}
        ${height || ""}
      `}
    >
      {label}
      {isLoading && <LoadingSpinner />}
    </button>
  );
};

export default Button;
