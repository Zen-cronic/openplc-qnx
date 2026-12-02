// Hand-written in the shape STruC++ v0.8.1 emits for main.st (see ../README.md).
#include "generated.hpp"

namespace strucpp {

// Located Variables Descriptor Array
LocatedVar locatedVars[2] = {
    { LocatedArea::Input, LocatedSize::Bit, 0, 0, {0, 0, 0}, nullptr },  // BUTTON AT %IX0.0
    { LocatedArea::Output, LocatedSize::Bit, 0, 0, {0, 0, 0}, nullptr }  // LAMP AT %QX0.0
};

Program_MAIN::Program_MAIN() {
    locatedVars[0].pointer = BUTTON.raw_ptr();
    locatedVars[1].pointer = LAMP.raw_ptr();
}

void Program_MAIN::run() {
    LAMP = !BUTTON.get();
}

Configuration_CONFIG0::Configuration_CONFIG0()
    : INSTANCE0()
{
    task_programs_storage[0] = &INSTANCE0;
    tasks_storage[0] = TaskInstance("TASK0", 20000000LL, 0, &task_programs_storage[0], 1);
    resources_storage[0] = ResourceInstance("RES0", "PLC", &tasks_storage[0], 1);
}

const char* Configuration_CONFIG0::get_name() const {
    return "CONFIG0";
}

ResourceInstance* Configuration_CONFIG0::get_resources() {
    return resources_storage;
}

size_t Configuration_CONFIG0::get_resource_count() const {
    return 1;
}

}  // namespace strucpp
