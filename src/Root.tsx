import { Composition, Folder } from "remotion";
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  STUDIO_FPS,
} from "./engine/safeZones";
import {
  UniversalProductVideo,
  calculateUniversalMetadata,
} from "./engine/UniversalProductVideo";
import { UniversalVideoPropsSchema } from "./engine/types";
import {
  TemplateT01,
  TemplateT01PropsSchema,
} from "./projects/_template/trials/t01/Composition";
import { T01_DURATION_FRAMES } from "./projects/_template/trials/t01/meta";
import {
  TemplateT02,
  TemplateT02PropsSchema,
} from "./projects/_template/trials/t02/Composition";
import { T02_DURATION_FRAMES } from "./projects/_template/trials/t02/meta";
import {
  Template3D,
  Template3DPropsSchema,
} from "./projects/_template/trials/t03/Composition";
import { T03_DURATION_FRAMES } from "./projects/_template/trials/t03/meta";
import { ATLAS_DURATION_FRAMES } from "./projects/atlas-lever-belt/timeline";
import {
  AtlasBeltT01,
  AtlasBeltT01PropsSchema,
} from "./projects/atlas-lever-belt/trials/t01/Composition";
import {
  AtlasBeltT02,
  AtlasBeltT02PropsSchema,
} from "./projects/atlas-lever-belt/trials/t02/Composition";

export const RemotionRoot = () => {
  return (
    <>
      <Composition
        id="UniversalProductVideo"
        component={UniversalProductVideo}
        durationInFrames={18 * STUDIO_FPS}
        fps={STUDIO_FPS}
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
        schema={UniversalVideoPropsSchema}
        calculateMetadata={calculateUniversalMetadata}
        defaultProps={{
          projectSlug: "_template",
          showSafeZones: false,
        }}
      />

      <Folder name="template">
        <Composition
          id="TemplateT01"
          component={TemplateT01}
          durationInFrames={T01_DURATION_FRAMES}
          fps={STUDIO_FPS}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          schema={TemplateT01PropsSchema}
          defaultProps={{
            showSafeZones: false,
          }}
        />
        <Composition
          id="TemplateT02"
          component={TemplateT02}
          durationInFrames={T02_DURATION_FRAMES}
          fps={STUDIO_FPS}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          schema={TemplateT02PropsSchema}
          defaultProps={{
            showSafeZones: false,
          }}
        />
        <Composition
          id="Template3D"
          component={Template3D}
          durationInFrames={T03_DURATION_FRAMES}
          fps={STUDIO_FPS}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          schema={Template3DPropsSchema}
          defaultProps={{
            showSafeZones: false,
          }}
        />
      </Folder>

      <Folder name="atlas-lever-belt">
        <Composition
          id="AtlasBeltT01"
          component={AtlasBeltT01}
          durationInFrames={ATLAS_DURATION_FRAMES}
          fps={STUDIO_FPS}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          schema={AtlasBeltT01PropsSchema}
          defaultProps={{
            showSafeZones: false,
          }}
        />
        <Composition
          id="AtlasBeltT02"
          component={AtlasBeltT02}
          durationInFrames={ATLAS_DURATION_FRAMES}
          fps={STUDIO_FPS}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          schema={AtlasBeltT02PropsSchema}
          defaultProps={{
            showSafeZones: false,
          }}
        />
      </Folder>
    </>
  );
};
