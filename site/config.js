// Settings for the landing page. Nothing else in site/ needs editing to publish it.
export const SITE = {
  // The demo video. Leave it empty and the page has no video section at all.
  // Set it to the YouTube video id (the part after watch?v=) and the section appears under the first screen.
  DEMO_VIDEO_YOUTUBE_ID: '',

  // The state names, with the line under each. They appear in the top band and beside the buttons.
  STATES: {
    starting: ['Starting', 'The line is coming together.'],
    running: ['Running', 'The belt carries each box to the gate.'],
    safe: ['Controller stopped', 'Outputs safe. Motor off, gate closed.'],
    waiting: ['Waiting for Start', 'The controller is back. The belt stays stopped until you press Start.'],
  },
};
