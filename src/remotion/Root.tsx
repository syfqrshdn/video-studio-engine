import type React from "react";
import { Composition, type CalculateMetadataFunction } from "remotion";
import {
  computeTotalDurationInFrames,
  createStarterProject,
  resolveRenderSpecs,
} from "../schema/projectSchema";
import { ProductVideo, type ProductVideoProps } from "./ProductVideo";

const defaultProject = createStarterProject("sample-product", "Sample Product");

const calculateProductVideoMetadata: CalculateMetadataFunction<
  ProductVideoProps
> = ({ props }) => {
  const specs = resolveRenderSpecs(props.project);
  const durationInFrames = computeTotalDurationInFrames(
    props.project.slides,
    specs.fps,
  );
  return {
    durationInFrames,
    fps: specs.fps,
    width: specs.width,
    height: specs.height,
  };
};

export const RemotionRoot: React.FC = () => {
  const defaultSpecs = resolveRenderSpecs(defaultProject);
  const defaultDuration = computeTotalDurationInFrames(
    defaultProject.slides,
    defaultSpecs.fps,
  );

  return (
    <Composition
      id="ProductVideo"
      component={ProductVideo}
      durationInFrames={defaultDuration}
      fps={defaultSpecs.fps}
      width={defaultSpecs.width}
      height={defaultSpecs.height}
      calculateMetadata={calculateProductVideoMetadata}
      defaultProps={{
        project: defaultProject,
        variant: "en_soft",
        assetMap: {},
        cutoutMap: {},
        depthMap: {},
        showSafeZones: false,
        showGridZones: false,
      }}
    />
  );
};
