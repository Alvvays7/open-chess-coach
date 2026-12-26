import Head from "next/head";

// heading: the page's name as its main heading, for screen readers only;
// for pages whose design shows no title of their own.
export const PageTitle = ({
  title,
  heading,
}: {
  title: string;
  heading?: string;
}) => {
  return (
    <>
      <Head>
        <title>{title}</title>
        <meta property="og:title" content={title} />
      </Head>
      {heading && <h1 style={VISUALLY_HIDDEN}>{heading}</h1>}
    </>
  );
};

export const VISUALLY_HIDDEN = {
  position: "absolute",
  width: 1,
  height: 1,
  margin: -1,
  padding: 0,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
  border: 0,
} as const;
