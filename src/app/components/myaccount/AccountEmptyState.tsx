const AccountEmptyState = ({ message }: { message: string }) => (
  <div className="max-w-[800px] mx-auto bg-surface-pale text-text-muted-dark rounded-[4px] py-[11px] px-[16px] flex items-center gap-[16px]">
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="25"
      height="25"
      viewBox="0 0 24 24"
      fill="#666666"
      aria-hidden="true"
      className="shrink-0"
    >
      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z" />
    </svg>
    <p className="text-[14px] leading-[21px]">{message}</p>
  </div>
);

export default AccountEmptyState;
