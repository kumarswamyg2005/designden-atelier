import { Empty, Page } from "../components/ui";

const NotFound = () => (
  <Page title="This page is not here" tab="Page not found">
    <Empty title="Nothing is cut to this address" action={["/", "Go to the home page"]}>The link may be old or mistyped.</Empty>
  </Page>
);

export default NotFound;
