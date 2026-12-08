Feedback on Milestone6 activities:

I-002 - Dismissable error banners - Seems to be working, but in folder and text comparison, no message is shown when an invalid path is set ( possibly comparator is not triggering any error ) - fixed

QoL-001 - File/Folder picker - Browse button not available to Text Compare and buttons is not working correctly for other comparators tabs ( folder, binary and three way )  - fixed

QoL-002 - Light Mode - No changes, it seems that light and dark mode changes only the base app background color and nothing else. Panels, labels and buttons seem to remain with the same color on both light and dark modes - fixed

QoL-004 - Undo/Redo - Undo seems to be affecting Left and Right File paths rather than the actual file changes - Not Fixed

Another issue, it seems that Plan changes to Milestone6 were removed where as only reference to draft file ( not its items ) was requested - Fixed 



New items

I-003 - Text filename label on Text compare, seems to be mirroring left/right filepath input, not current open file. Label should be updated on file load not on input change

I-004 - Folder comparison seems to be tagging all files as Hex. When opening comparison it defaults to text compare

QOL-006 - Start compare panes empty with no comparison. Currently some dummy path is added that triggers a compare action and possibly return an error message. On first load ( not triggered from folder compare, for instance ) it should not assume any file. In these cases, comparison panes should be empty