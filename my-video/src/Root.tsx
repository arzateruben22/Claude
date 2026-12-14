import { Composition } from "remotion";
import { TitleCard } from "./TitleCard";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="TitleCard"
        component={TitleCard}
        durationInFrames={300}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={{
          title: "PROJECT OC",
          subtitle: "Drive the coast. Live the life.",
          accent: "#ff9f5a",
        }}
      />
    </>
  );
};
