/**
 * Whether Yume's own dialog (AppDialog) is up. It covers the Undo toast, whose time must not run out unseen. Apart from
 * both, since the toast shows its errors in that dialog.
 */
let open = false;
export const setDialogOpen = (now: boolean) => {
  open = now;
};
export const isDialogOpen = () => open;
