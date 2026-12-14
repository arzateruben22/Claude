import type React from "react";
import { Interactive } from "remotion";

const TitleInner = ({
  children,
  style,
}: {
  readonly children: React.ReactNode;
  readonly style: React.CSSProperties;
}) => <h1 style={{ margin: 0, ...style }}>{children}</h1>;

export const Title = Interactive.create({
  Component: TitleInner,
  layout: "none",
  schema: {
    ...Interactive.textSchema,
    ...Interactive.childrenSchema,
  },
});
