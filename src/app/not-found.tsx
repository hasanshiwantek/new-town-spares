import StoreLayout from "./components/layout/StoreLayout";
import StoreNotFound from "./(store)/not-found";

export { metadata } from "./(store)/not-found";

// URLs that match no route render outside the route groups, so this adds the
// store header and footer itself
export default function NotFound() {
  return (
    <StoreLayout>
      <StoreNotFound />
    </StoreLayout>
  );
}
