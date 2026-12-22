import type { ReactNode } from "react";
import type { BlenderStatus } from "./api";
import { BuildProvider, useBuild, type BuildState } from "./state/build";
import { CompareProvider, useCompare, type CompareState } from "./state/compare";
import { DesignProvider, useDesign, type DesignState } from "./state/design";
import { ModelProvider, useModel, type ModelState } from "./state/model";
import { PrefsProvider, usePrefs, type Prefs } from "./state/prefs";
import { BlenderProvider, ProjectProvider, useBlender, useProject, type ProjectState } from "./state/project";
import { useWorkspace, WorkspaceProvider } from "./state/workspace";

/* The app's state, split by concern (review of 2026-12-21, migration step 1): each provider in state/ owns one
 * slice and resets it on a project switch. They nest in dependency order: a provider may read the ones
 * outside it, never the ones inside. useStore() is the old single-store interface, kept as a facade until
 * the components move to their module hooks (step 5). */

export type { ElementInfo, ModelInfo } from "./state/model";
export type { Theme } from "./state/prefs";
export { NARROW, useMedia } from "./state/prefs";
export { useHover } from "./state/model";
export { useBlender, useBuild, useCompare, useDesign, useModel, usePrefs, useProject, useWorkspace };

type Store = ProjectState & Prefs & DesignState & BuildState & ModelState & CompareState & { blender: BlenderStatus | null };

/** Every slice in one object: the interface the components were written against. New code should use the
 * slice it needs (useDesign, useModel, …), so it only re-renders when that slice changes. */
export function useStore(): Store {
  return {
    ...useProject(), ...usePrefs(), ...useDesign(), ...useBuild(), ...useModel(), ...useCompare(),
    blender: useBlender(),
  };
}

export function StoreProvider({ children }: { children: ReactNode }) {
  return (
    <PrefsProvider>
      <ProjectProvider>
        <BlenderProvider>
          <WorkspaceProvider>
            <DesignProvider>
              <BuildProvider>
                <ModelProvider>
                  <CompareProvider>{children}</CompareProvider>
                </ModelProvider>
              </BuildProvider>
            </DesignProvider>
          </WorkspaceProvider>
        </BlenderProvider>
      </ProjectProvider>
    </PrefsProvider>
  );
}
