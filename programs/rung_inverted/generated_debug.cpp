// Hand-written in the shape STruC++ v0.8.1 emits (see ../README.md).
// Per-project debugger pointer tables consumed by
// strucpp::debug::handle_*() in debug_dispatch.hpp.

#include "generated.hpp"
#include "debug_table.hpp"

extern ::strucpp::Configuration_CONFIG0 g_config;

namespace strucpp { namespace debug {

const Entry debug_arr_0[3] STRUCPP_DEBUG_FLASH = {
    { (void*)&g_config.INSTANCE0.BUTTON, TAG_BOOL, 0 },  // CONFIG0.RES0.INSTANCE0.BUTTON
    { (void*)&g_config.INSTANCE0.LAMP, TAG_BOOL, 0 },  // CONFIG0.RES0.INSTANCE0.LAMP
    { (void*)&g_config.INSTANCE0.ENO, TAG_BOOL, 0 },  // CONFIG0.RES0.INSTANCE0.ENO
};

const Entry* const debug_arrays[1] STRUCPP_DEBUG_FLASH = {
    debug_arr_0,
};

const uint16_t debug_array_counts[1] STRUCPP_DEBUG_FLASH = {
    3,
};

const uint8_t debug_array_count = 1;

// Retained leaves, in the order the retain blob packs them.
const RetainVar retain_vars[1] STRUCPP_DEBUG_FLASH = {
    { 0, 0 },  // placeholder — nothing is retained
};

const uint16_t retain_var_count = 0;

const uint32_t retain_layout_hash = 0x00000000;

} } // namespace strucpp::debug
