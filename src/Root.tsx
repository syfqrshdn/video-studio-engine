import { Composition, Folder } from "remotion";
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  STUDIO_FPS,
} from "./engine/safeZones";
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

export const RemotionRoot = () => {
  return (
    <>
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
      </Folder>
    </>
  );
};
