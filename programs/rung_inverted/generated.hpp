#pragma once

// Hand-written in the shape STruC++ v0.8.1 emits for main.st (see ../README.md).

#include "iec_types.hpp"
#include "iec_var.hpp"
#include "iec_global.hpp"
#include "iec_array.hpp"
#include "iec_located.hpp"
#include "iec_std_lib.hpp"
#include <cstddef>

namespace strucpp {

class Program_MAIN : public ProgramBase {
public:
    IEC_BOOL BUTTON;  // AT %IX0.0
    IEC_BOOL LAMP;  // AT %QX0.0

    // Implicit IEC 61131-3 ENO pin (mirrors EN)
    IEC_BOOL ENO = true;

    // Constructor
    Program_MAIN();

    // Run program
    void run() override;

#ifdef STRUCPP_THREADED
    void located_range(uint32_t* __off, uint32_t* __cnt) const override { *__off = 0; *__cnt = 2; }
#endif
};

class Configuration_CONFIG0 : public ConfigurationInstance {
public:
    // Program instances
    Program_MAIN INSTANCE0;

    // Task storage
    TaskInstance tasks_storage[1];
    ProgramBase* task_programs_storage[1];
    // Resource storage
    ResourceInstance resources_storage[1];

    // Constructor
    Configuration_CONFIG0();

    // ConfigurationInstance interface
    const char* get_name() const override;
    ResourceInstance* get_resources() override;
    size_t get_resource_count() const override;
};

// Located Variables Descriptor Array
extern LocatedVar locatedVars[2];
constexpr uint32_t locatedVarsCount = 2;

#ifdef STRUCPP_THREADED
constexpr uint32_t locatedGlobalsCount = 0;
#endif

}  // namespace strucpp
