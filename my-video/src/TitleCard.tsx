import {
  AbsoluteFill,
  Easing,
  Interactive,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Title } from "./Title";

type Props = {
  readonly title: string;
  readonly subtitle: string;
  readonly accent: string;
};

const clamp = {
  extrapolateLeft: "clamp",
  extrapolateRight: "clamp",
} as const;

const SunsetBackground: React.FC<{ accent: string }> = ({ accent }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const sunY = interpolate(frame, [0, durationInFrames], [620, 520], clamp);
  return (
    <AbsoluteFill
      style={{
        background:
          "linear-gradient(180deg, #0b1026 0%, #3b1f5c 45%, #d9566b 75%, #f6a75a 100%)",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: 960 - 260,
          top: sunY,
          width: 520,
          height: 520,
          borderRadius: "50%",
          background: `radial-gradient(circle, #ffe3a3 0%, ${accent} 70%, transparent 72%)`,
          opacity: 0.9,
        }}
      />
      {/* Ocean horizon */}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 820,
          bottom: 0,
          background: "linear-gradient(180deg, #1c2b55 0%, #0a1230 100%)",
        }}
      />
    </AbsoluteFill>
  );
};

const AnimatedTitle: React.FC<{ title: string }> = ({ title }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame: frame - 15, fps, config: { damping: 200 } });
  return (
    <Title
      name="Title"
      style={{
        fontFamily: "Helvetica Neue, Arial, sans-serif",
        fontSize: 180,
        fontWeight: 800,
        letterSpacing: interpolate(enter, [0, 1], [60, 12]),
        color: "white",
        textShadow: "0 8px 40px rgba(0,0,0,0.45)",
        opacity: enter,
        transform: `translateY(${interpolate(enter, [0, 1], [60, 0])}px)`,
      }}
    >
      {title}
    </Title>
  );
};

const AnimatedSubtitle: React.FC<{ subtitle: string; accent: string }> = ({
  subtitle,
  accent,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const opacity = interpolate(frame, [2 * fps, 3 * fps], [0, 1], {
    ...clamp,
    easing: Easing.bezier(0.16, 1, 0.3, 1),
  });
  const lineWidth = interpolate(frame, [1.5 * fps, 3 * fps], [0, 520], {
    ...clamp,
    easing: Easing.bezier(0.16, 1, 0.3, 1),
  });
  return (
    <>
      <Interactive.Div
        name="Accent line"
        style={{
          width: lineWidth,
          height: 6,
          borderRadius: 3,
          backgroundColor: accent,
          margin: "36px 0",
        }}
      />
      <Interactive.Div
        name="Subtitle"
        style={{
          fontFamily: "Helvetica Neue, Arial, sans-serif",
          fontSize: 64,
          fontWeight: 400,
          letterSpacing: 6,
          color: "#f5ecff",
          opacity,
        }}
      >
        {subtitle}
      </Interactive.Div>
    </>
  );
};

const FadeOut: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const opacity = interpolate(
    frame,
    [durationInFrames - fps, durationInFrames],
    [0, 1],
    clamp,
  );
  return <AbsoluteFill style={{ backgroundColor: "black", opacity }} />;
};

export const TitleCard: React.FC<Props> = ({ title, subtitle, accent }) => {
  return (
    <AbsoluteFill>
      <SunsetBackground accent={accent} />
      <AbsoluteFill
        style={{
          justifyContent: "center",
          alignItems: "center",
          paddingBottom: 120,
        }}
      >
        <AnimatedTitle title={title} />
        <AnimatedSubtitle subtitle={subtitle} accent={accent} />
      </AbsoluteFill>
      <FadeOut />
    </AbsoluteFill>
  );
};
