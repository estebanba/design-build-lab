import type { ReactNode } from "react";
import { BuildProvider } from "../modules/build/state";
import { CompareProvider } from "../modules/compare/state";
import { DesignProvider } from "../modules/design/state";
import { EditProvider } from "../modules/edit/state";
import { BlenderProvider } from "../modules/integrations/blender";
import { ModelProvider } from "../modules/model/state";
import { ProjectProvider } from "../modules/project/state";
import { WorkspaceProvider } from "./commands";
import { PrefsProvider } from "./prefs";

/** The app's state, one provider per module (review of 2026-12-21, steps 1 and 5). They nest in dependency
 * order: a provider may read the ones outside it, never the ones inside. Each module's state.tsx owns its
 * slice, resets it on a project switch and exposes one hook (useProject, useDesign, useBuild, useModel,
 * useCompare, useEdit); the shell's are usePrefs and useWorkspace. A component reads only the hooks it needs, so it
 * re-renders only when those slices change. */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <PrefsProvider>
      <ProjectProvider>
        <BlenderProvider>
          <WorkspaceProvider>
            <DesignProvider>
              <BuildProvider>
                <ModelProvider>
                  <EditProvider>
                    <CompareProvider>{children}</CompareProvider>
                  </EditProvider>
                </ModelProvider>
              </BuildProvider>
            </DesignProvider>
          </WorkspaceProvider>
        </BlenderProvider>
      </ProjectProvider>
    </PrefsProvider>
  );
}
